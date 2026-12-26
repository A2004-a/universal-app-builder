/**
 * A small Model Context Protocol server over stdin and stdout: one JSON-RPC message per line, no dependencies.
 * stdout carries protocol messages only; anything meant for people goes to stderr.
 */
import readline from 'node:readline';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_LINE = 64 * 1024 * 1024;

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);

/** Checks a value against the part of JSON Schema the tools use. Returns a list of problems in plain words. */
export function check(schema, v, at = '') {
  const name = at || 'arguments'; const t = typeOf(v); const types = [schema.type].flat().filter(Boolean);
  if (types.length && !types.includes(t) && !(t === 'integer' && types.includes('number'))) return [`${name} must be ${types.join(' or ')}, not ${t}`];
  if (schema.enum && !schema.enum.includes(v)) return [`${name} must be one of: ${schema.enum.join(', ')}`];
  const bad = [];
  if (t === 'string') {
    if (schema.minLength && v.length < schema.minLength) bad.push(`${name} must not be empty`);
    if (schema.maxLength && v.length > schema.maxLength) bad.push(`${name} is longer than ${schema.maxLength} characters`);
  }
  if (t === 'integer' || t === 'number') {
    if (schema.minimum !== undefined && v < schema.minimum) bad.push(`${name} must be ${schema.minimum} or more`);
    if (schema.maximum !== undefined && v > schema.maximum) bad.push(`${name} must be ${schema.maximum} or less`);
  }
  if (t === 'array') {
    if (schema.minItems && v.length < schema.minItems) bad.push(`${name} needs at least ${schema.minItems} item`);
    if (schema.items) v.forEach((x, i) => bad.push(...check(schema.items, x, `${name}[${i}]`)));
  }
  if (t === 'object') {
    const known = schema.properties || {};
    for (const k of schema.required || []) if (!Object.hasOwn(v, k)) bad.push(`${at ? `${at}.` : ''}${k} is missing`);
    for (const [k, x] of Object.entries(v)) {
      if (Object.hasOwn(known, k)) bad.push(...check(known[k], x, at ? `${at}.${k}` : k));
      else if (schema.additionalProperties === false) bad.push(`${at ? `${at}.` : ''}${k} is not known (allowed: ${Object.keys(known).join(', ') || 'nothing'})`);
      else if (typeof schema.additionalProperties === 'object') bad.push(...check(schema.additionalProperties, x, at ? `${at}.${k}` : k));
    }
  }
  return bad;
}

const block = (x) => (x?.png ? { type: 'image', data: x.png, mimeType: 'image/png' } : { type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x, null, 1) });

/** tools: [{ name, title, description, inputSchema, annotations, queue, run(args, ctx) }]. Tools with the same `queue` run one at a time. */
export function createServer({ info, instructions, tools, resources = [], input = process.stdin, output = process.stdout, onClose = () => {} }) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const running = new Map(); const queues = new Map();
  let open = true;
  const send = (m) => { if (open) output.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`); };
  const fail = (id, code, message) => send({ id, error: { code, message } });

  async function call(id, params) {
    const tool = byName.get(params?.name);
    if (!tool) return fail(id, -32602, `Unknown tool: ${params?.name}`);
    const args = params.arguments ?? {};
    const problems = check(tool.inputSchema, args);
    if (problems.length) return send({ id, result: { isError: true, content: [{ type: 'text', text: `${tool.name}: ${problems.join('; ')}.` }] } });
    const stop = new AbortController(); running.set(id, stop);
    const token = params._meta?.progressToken; let step = 0;
    const ctx = { signal: stop.signal, progress: (message) => { if (token !== undefined && !stop.signal.aborted) send({ method: 'notifications/progress', params: { progressToken: token, progress: ++step, message } }); } };
    const work = async () => {
      if (stop.signal.aborted) return;
      let result;
      try {
        const r = await tool.run(args, ctx);
        result = { content: (Array.isArray(r) ? r : [r]).map(block) };
      } catch (e) { result = { isError: true, content: [{ type: 'text', text: e?.message || String(e) }, ...(e?.extra ? [block(e.extra)] : [])] }; }
      if (!stop.signal.aborted) send({ id, result }); // a cancelled request gets no answer
    };
    const q = tool.queue; const before = (q && queues.get(q)) || Promise.resolve();
    const mine = q ? before.then(work) : work(); if (q) queues.set(q, mine);
    await mine; running.delete(id);
    return undefined;
  }

  async function handle(m) {
    if (typeOf(m) !== 'object' || m.jsonrpc !== '2.0') return fail(m?.id ?? null, -32600, 'Not a JSON-RPC 2.0 message');
    if (typeof m.method !== 'string') return undefined; // an answer to something we never asked
    if (m.id === undefined) { if (m.method === 'notifications/cancelled') running.get(m.params?.requestId)?.abort(); return undefined; }
    switch (m.method) {
      case 'initialize': return send({ id: m.id, result: { protocolVersion: VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0], capabilities: { tools: {}, resources: {} }, serverInfo: info, instructions } });
      case 'ping': return send({ id: m.id, result: {} });
      case 'tools/list': return send({ id: m.id, result: { tools: tools.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })) } });
      case 'tools/call': return call(m.id, m.params);
      case 'resources/list': return send({ id: m.id, result: { resources: resources.map(({ read, ...r }) => r) } });
      case 'resources/templates/list': return send({ id: m.id, result: { resourceTemplates: [] } });
      case 'resources/read': {
        const r = resources.find((x) => x.uri === m.params?.uri);
        return r ? send({ id: m.id, result: { contents: [{ uri: r.uri, mimeType: r.mimeType, text: r.read() }] } }) : fail(m.id, -32002, `Unknown resource: ${m.params?.uri}`);
      }
      default: return fail(m.id, -32601, `Unknown method: ${m.method}`);
    }
  }

  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    if (line.length > MAX_LINE) { fail(null, -32600, 'Message too large'); return; }
    let m; try { m = JSON.parse(line); } catch { fail(null, -32700, 'Not valid JSON'); return; }
    for (const x of Array.isArray(m) && m.length ? m : [m]) handle(x).catch((e) => fail(x?.id ?? null, -32603, e.message));
  });
  rl.on('close', () => { open = false; for (const s of running.values()) s.abort(); onClose(); });
  output.on('error', () => { open = false; });
  return { send };
}
