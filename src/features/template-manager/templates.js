/**
 * Built-in starter project templates (single-file HTML & multi-file PWA).
 */

import { toBytes } from '../../utils/bytes.js';

export const TEMPLATES = [
  {
    id: 'blank-html',
    name: 'Blank Responsive HTML',
    type: 'single-file-html',
    description: 'Minimal accessible single-file starter ready for all 6 platforms.',
    files: () => [
      {
        path: 'index.html',
        data: toBytes(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>My App</title>
  <style>
    body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#0f172a;color:#f8fafc}
    main{padding:24px;text-align:center;max-width:480px}
    button{padding:12px 20px;border-radius:10px;border:0;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer}
  </style>
</head>
<body>
  <main>
    <h1>Hello Universal App</h1>
    <p id="status">Tap the button to test interactivity.</p>
    <button id="btn">Count: 0</button>
  </main>
  <script>
    let n = 0;
    document.getElementById('btn').addEventListener('click', () => {
      n++;
      document.getElementById('btn').textContent = 'Count: ' + n;
      document.getElementById('status').textContent = 'Interactive state working!';
    });
  </script>
</body>
</html>`),
      },
    ],
  },
  {
    id: 'multi-file-pwa',
    name: 'Multi-File Offline Utility',
    type: 'multi-file-web',
    description: 'Separated HTML, CSS, and JS project structure ready for Android, Desktop, iOS & PWA.',
    files: () => [
      {
        path: 'index.html',
        data: toBytes(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Notes Utility</title>
  <link rel="stylesheet" href="css/app.css">
</head>
<body>
  <main class="card">
    <h1>Quick Notes</h1>
    <textarea id="note" placeholder="Write offline notes..."></textarea>
    <button id="save">Save Locally</button>
    <small id="saved"></small>
  </main>
  <script src="js/app.js"></script>
</body>
</html>`),
      },
      {
        path: 'css/app.css',
        data: toBytes(`*{box-sizing:border-box}body{font-family:system-ui,sans-serif;margin:0;padding:24px;background:#f8fafc;color:#0f172a}.card{max-width:520px;margin:0 auto;background:#fff;padding:20px;border-radius:16px;box-shadow:0 8px 24px rgba(15,23,42,.08)}textarea{width:100%;min-height:140px;padding:12px;border-radius:10px;border:1px solid #cbd5e1}button{margin-top:12px;padding:10px 18px;border-radius:10px;border:0;background:#1c5fd0;color:#fff;font-weight:700;cursor:pointer}`),
      },
      {
        path: 'js/app.js',
        data: toBytes(`const note = document.getElementById('note');\nconst saved = document.getElementById('saved');\nnote.value = localStorage.getItem('uab-demo-note') || '';\ndocument.getElementById('save').addEventListener('click', () => {\n  localStorage.setItem('uab-demo-note', note.value);\n  saved.textContent = 'Saved at ' + new Date().toLocaleTimeString();\n});\n`),
      },
    ],
  },
];

export function listTemplates() {
  return TEMPLATES.map(({ id, name, type, description }) => ({ id, name, type, description }));
}

export function getTemplate(id) {
  const tpl = TEMPLATES.find((t) => t.id === id);
  return tpl ? { ...tpl, files: tpl.files() } : null;
}
