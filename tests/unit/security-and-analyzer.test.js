import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeRelativePath, validateArchiveEntries, resolveRelativePath } from '../../src/utils/path-safety.js';
import { analyzeProject } from '../../src/services/validation-service/project-analyzer.js';
import { redactSecrets } from '../../src/services/signing-service/signing-service.js';
import { toBytes } from '../../src/utils/bytes.js';

test('path-safety blocks traversal, absolute paths, Windows reserved names, and collisions', () => {
  assert.equal(isSafeRelativePath('assets/app.js'), true);
  assert.equal(isSafeRelativePath('../etc/passwd'), false);
  assert.equal(isSafeRelativePath('a/../../b'), false);
  assert.equal(isSafeRelativePath('/etc/passwd'), false);
  assert.equal(isSafeRelativePath('C:\\Windows\\System32\\cmd.exe'), false);

  const check = validateArchiveEntries([
    { path: 'index.html' },
    { path: 'Index.HTML' },
    { path: 'sub/CON.txt' },
  ]);
  assert.equal(check.valid, false);
  assert.ok(check.problems.some((p) => /reserved/i.test(p.reason)));
  assert.ok(check.problems.some((p) => /colliding|duplicate/i.test(p.reason)));

  assert.equal(resolveRelativePath('pages/about.html', '../css/main.css'), 'css/main.css');
  assert.equal(resolveRelativePath('index.html', 'https://cdn.example.com/a.js'), null);
});

test('analyzeProject detects single-file HTML, missing refs, APIs, and security findings', () => {
  const single = analyzeProject([{ path: 'index.html', data: toBytes('<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body>Hi</body></html>') }]);
  assert.equal(single.projectType, 'single-file-html');
  assert.equal(single.responsive.hasViewport, true);

  const multi = analyzeProject([
    {
      path: 'index.html',
      data: toBytes('<html><head><link rel="stylesheet" href="missing.css"></head><body><script src="app.js"></script><a href="https://cdn.example.com/x">x</a></body></html>'),
    },
    {
      path: 'app.js',
      data: toBytes('const k = "AIzaSyD12345678901234567890123456789012"; eval("1+1"); navigator.usb.requestDevice({}); fetch("/api/data");'),
    },
  ]);
  assert.equal(multi.projectType, 'multi-file-web');
  assert.ok(multi.missingResources.some((m) => m.reference === 'missing.css'));
  assert.ok(multi.externalDependencies.some((u) => u.includes('cdn.example.com')));
  assert.ok(multi.securityFindings.some((f) => f.rule === 'hardcoded-secret'));
  assert.ok(multi.securityFindings.some((f) => f.rule === 'unsafe-eval'));
  assert.ok(multi.unsupportedApis.some((a) => a.api.includes('WebUSB')));
  assert.equal(multi.responsive.hasViewport, false);
});

test('redactSecrets masks credential values', () => {
  const out = redactSecrets('keystorePassword=mySuperSecret123 token: abcdef');
  assert.equal(out.includes('mySuperSecret123'), false);
  assert.equal(out.includes('abcdef'), false);
});
