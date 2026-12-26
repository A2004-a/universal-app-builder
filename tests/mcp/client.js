/** A plain MCP client for tests: starts the real server and speaks JSON-RPC over its pipes, like an assistant would. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { ROOT } from '../../scripts/lib/engines.js';

export function connect({ args = [], env = {}, cwd = ROOT } = {}) {
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts/mcp-server.js'), ...args], { cwd, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map(); const notes = []; const strange = []; let n = 0; let err = ''; let closed = null;
  child.stderr.on('data', (d) => { err += d; });
  readline.createInterface({ input: child.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { strange.push(l); return; } if (m.id !== undefined && m.id !== null && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else notes.push(m); });
  const exit = new Promise((r) => { child.on('exit', (code) => { closed = code ?? 1; for (const w of waiting.values()) w({ error: { message: `server ended: ${err}` } }); r(closed); }); });
  const raw = (line) => child.stdin.write(`${line}\n`);
  const request = (method, params) => { const id = ++n; const p = new Promise((r) => { waiting.set(id, r); }); raw(JSON.stringify({ jsonrpc: '2.0', id, method, params })); p.id = id; return p; };
  /** Returns { ok, text, data, image }. */
  const call = async (name, args_ = {}, meta) => {
    const m = await request('tools/call', { name, arguments: args_, ...(meta ? { _meta: meta } : {}) }); if (m.error) return { ok: false, text: m.error.message, code: m.error.code };
    const text = m.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'); let data; try { data = JSON.parse(m.result.content.find((c) => c.type === 'text')?.text); } catch { data = null; }
    return { ok: !m.result.isError, text, data, image: m.result.content.find((c) => c.type === 'image') };
  };
  const init = async (version = '2025-06-18') => { const r = await request('initialize', { protocolVersion: version, capabilities: {}, clientInfo: { name: 'test', version: '1' } }); raw(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })); return r.result; };
  const close = () => { child.stdin.end(); return exit; };
  return { child, raw, request, call, init, close, notes, strange, exit, stderr: () => err };
}
