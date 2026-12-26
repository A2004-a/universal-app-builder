/**
 * Runs every feature check in a real Chromium: node tests/browser/run.mjs [F16 F30 …]
 * Needs Playwright (npm i -D playwright, or PLAYWRIGHT=/path/to/node_modules/playwright). Not part of npm test.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createStaticServer } from '../../scripts/serve.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let pw; try { pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright'); } catch { console.error('Playwright is not installed. Run: npm i --no-save playwright && npx playwright install chromium'); process.exit(2); }
const only = process.argv.slice(2);
const server = createStaticServer(path.resolve(here, '../..')); await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
const browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
// Four separate windows, each with its own storage, share the list; every check stands on its own.
const jobs = only.length ? 1 : 4;
const parts = await Promise.all(Array.from({ length: jobs }, async (_, i) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' }); await page.waitForTimeout(1200);
  await page.addScriptTag({ path: path.join(here, 'harness.js') });
  await page.evaluate(([o, s]) => { if (o.length) window.__only = o; if (s[1] > 1) window.__shard = s; }, [only, [i, jobs]]);
  await page.addScriptTag({ path: path.join(here, 'features.js') });
  await page.waitForFunction(() => window.__features, null, { timeout: 240000 });
  const kit = await page.evaluate(() => (window.__kit ? Array.from(window.__kit) : null)); if (kit && process.env.KIT) fs.writeFileSync(process.env.KIT, Buffer.from(kit));
  return page.evaluate(() => window.__features);
}));
const res = parts.flat().sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
for (const r of res) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.id.padEnd(20)} ${r.name.padEnd(52)} ${String(r.ms).padStart(6)} ms  ${r.note.slice(0, 260)}`);
console.log(`${res.filter((r) => r.ok).length} of ${res.length} features passed`);
await browser.close(); server.close(); process.exitCode = res.every((r) => r.ok) ? 0 : 1;
