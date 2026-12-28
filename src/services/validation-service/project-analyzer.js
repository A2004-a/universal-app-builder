/**
 * Automatic Project Analyzer for single-file HTML and multi-file web projects.
 * Never modifies original project files.
 */

import { toText, formatBytes } from '../../utils/bytes.js';
import { normalizePosixPath, resolveRelativePath, isSafeRelativePath } from '../../utils/path-safety.js';

const SECRET_PATTERNS = [
  { name: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Google API Key', re: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  { name: 'OpenAI / Secret Key', re: /\bsk-(?!ant-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/ },
  { name: 'Anthropic API Key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: 'Private Key Block', re: /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/ },
  { name: 'GitHub Token', re: /\b(?:gh[oprsu]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/ },
  { name: 'Slack Token', re: /\bxox[abprs]-[A-Za-z0-9-]{20,}/ },
  { name: 'Stripe Live Key', re: /\b[rs]k_live_[0-9A-Za-z]{20,}\b/ },
];

const API_CHECKS = [
  { api: 'navigator.usb (WebUSB)', re: /\bnavigator\.usb\b/, platforms: ['ios', 'android-webview', 'safari'] },
  { api: 'navigator.serial (Web Serial)', re: /\bnavigator\.serial\b/, platforms: ['ios', 'android-webview', 'safari'] },
  { api: 'navigator.bluetooth (Web Bluetooth)', re: /\bnavigator\.bluetooth\b/, platforms: ['ios', 'android-webview'] },
  { api: 'showOpenFilePicker (File System Access)', re: /\bshow(?:Open|Save)FilePicker\b/, platforms: ['ios', 'android-webview'] },
  { api: 'window.open() popups', re: /\bwindow\.open\s*\(/, platforms: ['ios', 'android-webview', 'desktop-kiosk'] },
  { api: 'Notification API', re: /\bnew\s+Notification\s*\(|\bNotification\.requestPermission/, platforms: ['android-webview', 'ios-webview'] },
  { api: 'Service Worker registration', re: /navigator\.serviceWorker\.register/, platforms: ['windows-file-protocol'] },
  { api: 'Root-relative fetch("/...")', re: /\bfetch\s*\(\s*['"]\/(?!\/)[^'"]*['"]/, platforms: ['windows-file-protocol', 'android-assets'] },
];

function classifyFile(path) {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (['html', 'htm'].includes(ext)) return 'html';
  if (['css', 'scss', 'sass', 'less'].includes(ext)) return 'css';
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx'].includes(ext)) return 'js';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'avif', 'bmp'].includes(ext)) return 'images';
  if (['woff', 'woff2', 'ttf', 'otf', 'eot'].includes(ext)) return 'fonts';
  if (['mp3', 'wav', 'ogg', 'mp4', 'webm', 'mov', 'm4a'].includes(ext)) return 'media';
  if (['json', 'webmanifest', 'xml', 'csv', 'txt', 'md'].includes(ext)) return 'data';
  return 'other';
}

function detectFrameworks(files) {
  const names = new Set(files.map((f) => f.path.toLowerCase()));
  const pkgFile = files.find((f) => f.path.toLowerCase() === 'package.json');
  let pkg = null;
  if (pkgFile?.data) {
    try {
      pkg = JSON.parse(toText(pkgFile.data));
    } catch {
      pkg = null;
    }
  }
  const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
  const detected = [];
  const add = (name, version = null) => detected.push({ name, version });

  if (deps.vite || names.has('vite.config.js') || names.has('vite.config.ts') || names.has('vite.config.mjs')) add('Vite', deps.vite || null);
  if (deps.react) add('React', deps.react);
  if (deps.vue) add('Vue', deps.vue);
  if (deps['@angular/core'] || names.has('angular.json')) add('Angular', deps['@angular/core'] || null);
  if (deps['@capacitor/core'] || names.has('capacitor.config.json') || names.has('capacitor.config.ts')) add('Capacitor', deps['@capacitor/core'] || null);
  if (deps.electron || names.has('electron-builder.json') || names.has('electron-builder.yml')) add('Electron', deps.electron || null);
  if (deps['@tauri-apps/api'] || names.has('src-tauri/tauri.conf.json')) add('Tauri', deps['@tauri-apps/api'] || null);
  if (deps.next) add('Next.js', deps.next);

  let routing = 'static-pages';
  if (deps['react-router-dom'] || deps['react-router']) routing = 'react-router';
  else if (deps['vue-router']) routing = 'vue-router';
  else if (deps['@angular/router']) routing = 'angular-router';

  return {
    frameworks: detected,
    primaryFramework: detected[0]?.name || null,
    routing,
    packageName: pkg?.name || null,
    packageVersion: pkg?.version || null,
    scripts: pkg?.scripts ? Object.keys(pkg.scripts) : [],
    dependencyCount: Object.keys(deps).length,
    envFiles: files.filter((f) => /(^|\/)\.env(\.|$)/i.test(f.path)).map((f) => f.path),
  };
}

export function analyzeProject(rawFiles = [], meta = {}) {
  const files = (rawFiles || []).map((f) => ({
    path: normalizePosixPath(f.path || f.name || ''),
    data: f.data,
    size: f.data ? f.data.length : f.size || 0,
  }));

  const inventory = { html: [], css: [], js: [], images: [], fonts: [], media: [], data: [], other: [] };
  const exact = new Set(files.map((f) => f.path));
  const byLower = new Map(files.map((f) => [f.path.toLowerCase(), f.path]));
  /** Notes a reference to a file that is not there, or whose name differs only in capital letters. */
  const checkRef = (source, ref) => {
    if (/\$\{|\{\{|<%/.test(ref)) return; // filled in by a template while the page runs
    let clean = resolveRelativePath(source, ref);
    if (!clean) return;
    try { clean = decodeURIComponent(clean); } catch { /* a plain % in the name */ }
    if (exact.has(clean) || exact.has(`${clean}/index.html`)) return;
    const found = byLower.get(clean.toLowerCase());
    if (missingResources.some((m) => m.source === source && m.reference === ref)) return;
    missingResources.push(found ? { source, reference: ref, found } : { source, reference: ref });
  };
  const externalSet = new Set();
  const missingResources = [];
  const unsupportedApis = [];
  const securityFindings = [];

  let totalBytes = 0;
  let hasViewport = false;
  let hasMediaQueries = false;
  let hasManifestLink = false;
  let hasServiceWorker = false;
  let entry = null;

  for (const f of files) {
    totalBytes += f.size;
    if (!isSafeRelativePath(f.path)) {
      securityFindings.push({
        severity: 'high',
        rule: 'unsafe-path',
        source: f.path,
        detail: 'File path contains traversal segments ("..") or absolute prefix.',
      });
    }
    const kind = classifyFile(f.path);
    inventory[kind].push(f.path);
  }

  const indexRoot = inventory.html.find((p) => /^index\.html?$/i.test(p));
  entry = (meta.entry && inventory.html.find((p) => p.toLowerCase() === meta.entry.toLowerCase()))
    || indexRoot
    || inventory.html.find((p) => /(^|\/)index\.html?$/i.test(p))
    || inventory.html[0]
    || null;

  const frameworkInfo = detectFrameworks(files);
  const projectType = files.length === 0
    ? 'empty'
    : frameworkInfo.primaryFramework
      ? frameworkInfo.primaryFramework.toLowerCase() + '-project'
      : files.length === 1 && inventory.html.length === 1
        ? 'single-file-html'
        : 'multi-file-web';

  for (const f of files) {
    const kind = classifyFile(f.path);
    if (!['html', 'css', 'js', 'data'].includes(kind) || !f.data) continue;
    if (f.size > 2 * 1024 * 1024) continue; // skip huge bundles from regex scanning
    const text = toText(f.data);

    // Secrets scan
    for (const pat of SECRET_PATTERNS) {
      if (pat.re.test(text)) {
        securityFindings.push({
          severity: 'high',
          rule: 'hardcoded-secret',
          source: f.path,
          detail: `Possible ${pat.name} detected. Move secrets to a backend or environment variables.`,
        });
      }
    }

    // Security anti-patterns
    if (kind === 'html' || kind === 'js') {
      if (/\beval\s*\(/.test(text)) {
        securityFindings.push({
          severity: 'medium',
          rule: 'unsafe-eval',
          source: f.path,
          detail: 'Uses eval(), which breaks strict CSP and introduces code injection risk.',
        });
      }
      if (/javascript\s*:/i.test(text)) {
        securityFindings.push({
          severity: 'medium',
          rule: 'javascript-url',
          source: f.path,
          detail: 'Contains javascript: URL handler; prefer addEventListener().',
        });
      }
      if (/\bdocument\.write\s*\(/.test(text)) {
        securityFindings.push({
          severity: 'low',
          rule: 'document-write',
          source: f.path,
          detail: 'Uses document.write(), which slows parsing and can cause blank screens.',
        });
      }
      if (/\bhttp:\/\/(?!localhost|127\.0\.0\.1|schemas\.|www\.w3\.org|www\.apple\.com)/i.test(text)) {
        securityFindings.push({
          severity: 'low',
          rule: 'cleartext-http',
          source: f.path,
          detail: 'References an http:// URL. Android/iOS block cleartext traffic by default; prefer https://.',
        });
      }
    }

    // External URLs
    const urlRe = /https?:\/\/[A-Za-z0-9.\-]+(?::\d+)?(?:\/[^"'\s)<>]*)?/g;
    let um;
    while ((um = urlRe.exec(text)) !== null) {
      const u = um[0];
      if (!/schemas\.(android|microsoft|openxmlformats)\.org|w3\.org|apple\.com\/DTDs/.test(u)) {
        externalSet.add(u);
      }
    }

    // API compatibility checks
    if (kind === 'html' || kind === 'js') {
      for (const check of API_CHECKS) {
        if (check.re.test(text)) {
          unsupportedApis.push({ api: check.api, platforms: check.platforms, source: f.path });
          if (check.api.includes('Service Worker')) hasServiceWorker = true;
        }
      }
    }

    // HTML specific checks
    if (kind === 'html') {
      if (/<meta[^>]+name\s*=\s*["']?viewport["']?/i.test(text)) hasViewport = true;
      if (/@media\b/i.test(text)) hasMediaQueries = true;
      if (/<link[^>]+rel\s*=\s*["']?manifest["']?/i.test(text)) hasManifestLink = true;

      const refRe = /<[a-z][^>]*?\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
      let rm;
      const tags = text.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1'); // not comments or code
      while ((rm = refRe.exec(tags)) !== null) {
        const ref = (rm[1] ?? rm[2] ?? rm[3]).trim();
        if (!ref || ref.startsWith('#') || /^(https?:|data:|blob:|mailto:|tel:|javascript:|\/\/)/i.test(ref)) continue;
        checkRef(f.path, ref);
      }
    }

    // CSS specific checks
    if (kind === 'css') {
      if (/@media\b/i.test(text)) hasMediaQueries = true;
      const cssUrlRe = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
      let cm;
      while ((cm = cssUrlRe.exec(text)) !== null) {
        const ref = cm[1].trim();
        if (!ref || /^(https?:|data:|blob:|\/\/|#)/i.test(ref)) continue;
        checkRef(f.path, ref);
      }
    }
  }

  const responsiveIssues = [];
  if (inventory.html.length > 0 && !hasViewport) {
    responsiveIssues.push('Missing <meta name="viewport" content="width=device-width, initial-scale=1"> for mobile scaling.');
  }
  if (inventory.html.length > 0 && !hasMediaQueries) {
    responsiveIssues.push('No @media queries detected; verify layout on both phones and desktops.');
  }

  const platformSuggestions = {
    android: [
      !hasViewport ? 'Add viewport meta tag before building APK/AAB.' : 'Viewport meta tag present.',
      externalSet.size > 0 ? 'External URLs detected — ensure Internet permission is enabled.' : 'No external URLs detected — app can run offline without Internet permission.',
      totalBytes > 10 * 1024 * 1024 ? 'Bundle exceeds 10 MB — shrink images or convert PNG/JPG to WebP.' : 'Bundle size is compact for mobile distribution.',
    ],
    windows: [
      unsupportedApis.some((a) => a.api.includes('Root-relative fetch'))
        ? 'Avoid root-relative fetch("/...") for file:// standalone .exe runs; the built-in packager rewrites static paths.'
        : 'Asset paths look compatible with desktop packaging.',
    ],
    macos: [
      'Provide a high-res square icon (1024x1024 PNG) for crisp .icns generation.',
      'Code signing and notarization require a macOS machine and Apple Developer ID certificate.',
    ],
    linux: [
      'Provide a square PNG icon (512x512) for desktop entry integration.',
    ],
    ios: [
      'iOS IPA signing and App Store submission require macOS, Xcode, and an Apple Developer account.',
      unsupportedApis.some((a) => a.platforms.includes('ios'))
        ? 'Some browser APIs used here are unavailable in iOS WebView/Safari; test fallbacks.'
        : 'No blocked iOS browser APIs detected.',
    ],
    web: [
      !hasManifestLink ? 'Web/PWA exporter will automatically generate and link manifest.webmanifest.' : 'Web manifest link already present.',
      !hasServiceWorker ? 'Web/PWA exporter will generate an offline-first sw.js Service Worker.' : 'Service Worker registration already present.',
    ],
  };

  const manifest = {
    schema: 'universal-app-builder/analysis-manifest@1',
    name: meta.name || 'Untitled App',
    appId: meta.appId || 'com.example.app',
    versionName: meta.versionName || '1.0.0',
    projectType,
    entry,
    totalFiles: files.length,
    totalBytes,
    totalSizeLabel: formatBytes(totalBytes),
    hasViewport,
    hasMediaQueries,
    hasManifestLink,
    hasServiceWorker,
    analyzedAt: new Date().toISOString(),
  };

  return {
    projectType,
    entry,
    totalFiles: files.length,
    totalBytes,
    totalSizeLabel: formatBytes(totalBytes),
    frameworkInfo,
    inventory,
    externalDependencies: [...externalSet].sort(),
    missingResources,
    responsive: { hasViewport, hasMediaQueries, issues: responsiveIssues },
    unsupportedApis,
    securityFindings,
    platformSuggestions,
    manifest,
  };
}
