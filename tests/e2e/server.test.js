import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createStaticServer } from '../../scripts/serve.js';

function httpGet(port, urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method: 'GET' }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('Static server serves index.html, all linked CSS/JS/SVG assets with 200 OK, and blocks traversal', async () => {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const home = await httpGet(port, '/');
    assert.equal(home.status, 200);
    assert.equal(home.headers['x-content-type-options'], 'nosniff');
    assert.match(home.headers['content-type'], /text\/html/);

    const refs = [...home.body.matchAll(/\b(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1].slice(1));
    assert.ok(refs.length >= 15, `Expected modular asset references, got ${refs.length}`);

    for (const ref of refs) {
      const r = await httpGet(port, ref);
      assert.equal(r.status, 200, `Asset failed to load: ${ref} (${r.status})`);
      assert.ok(r.body.length > 0, `Empty asset: ${ref}`);
    }

    // Security: path traversal blocked
    const trav1 = await httpGet(port, '/../package.json');
    assert.equal(trav1.status, 403);
    const trav2 = await httpGet(port, '/%2e%2e/package.json');
    assert.equal(trav2.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
