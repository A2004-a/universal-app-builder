/**
 * Universal Cross-Platform App Builder UI Panel.
 * Mounts cleanly in #universalBuilderRoot without hiding or modifying any legacy section.
 */

import { analyzeProject } from '../../services/validation-service/project-analyzer.js';
import { readLegacyUiContext, readLegacyUiContextAsync, loadFilesIntoLegacyApp } from '../../services/build-service/build-service.js';
import { downloadBytes } from '../../services/file-service/file-service.js';
import { createBuildReport, buildChecksumList } from '../../services/export-service/export-service.js';
import { generateCycloneDxSbom } from '../../services/export-service/artifact-store.js';
import { buildAiDiagnosticBundle } from '../../services/ai-assistant/diagnostic-builder.js';
import { createZip } from '../../utils/zip-utils.js';
import { formatDuration } from '../../utils/bytes.js';
import { bindBuildProgress } from '../../hooks/lifecycle.js';
import { UI_PLATFORMS, applyUiPlatform, getSavedUiPlatform, getShortcutLabel } from '../../core/platform-ui.js';

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const child of children) {
    if (child == null) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function mountUniversalPanel(app, mountNode) {
  if (!mountNode) return null;

  let activeTab = 'platforms';
  let lastAnalysis = null;
  let lastResults = [];
  const selectedPlatforms = new Set(['web', 'android']);
  const logLines = ['Universal Cross-Platform Build Engine ready. All project tools remain active across the workspace.'];

  const consoleEl = el('div', { class: 'uab-console', role: 'log', 'aria-live': 'polite' }, logLines.join('\n'));
  const progressBar = el('div', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });
  const progressWrap = el('div', { class: 'uab-progress' }, progressBar);
  const statusEl = el('span', { class: 'uab-sub' }, 'Idle');

  function appendLog(line, level = 'info') {
    app.logger?.[level]?.(line);
    logLines.push(`[${new Date().toLocaleTimeString()}] ${line}`);
    if (logLines.length > 200) logLines.shift();
    consoleEl.textContent = logLines.join('\n');
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  async function copyTextSafe(text, label = 'Copied') {
    try {
      await navigator.clipboard.writeText(text);
      app.notifications?.notify(label, { level: 'info' });
    } catch {
      appendLog(`Clipboard copy unavailable for: ${label}`, 'warn');
    }
  }

  bindBuildProgress(app.events, {
    onStart: (job) => {
      statusEl.textContent = `Building ${job.platformName}...`;
      progressBar.style.width = '10%';
      progressBar.setAttribute('aria-valuenow', '10');
    },
    onProgress: ({ progress, statusText }) => {
      progressBar.style.width = `${progress}%`;
      progressBar.setAttribute('aria-valuenow', String(progress));
      if (statusText) statusEl.textContent = statusText;
    },
    onLog: ({ platformId, level, message }) => {
      appendLog(`[${platformId}:${level}] ${message}`);
    },
    onComplete: (job) => {
      statusEl.textContent = `${job.platformName} verified & complete`;
    },
    onFail: (job) => {
      statusEl.textContent = `${job.platformName} failed: ${job.error}`;
    },
    onCancel: (job) => {
      statusEl.textContent = `${job.platformName} cancelled`;
    },
  });

  const panelPlatforms = el('div', {});
  const panelAnalyzer = el('div', { class: 'uab-hidden' });
  const panelHistory = el('div', { class: 'uab-hidden' });
  const panelRegistry = el('div', { class: 'uab-hidden' });

  const tabBtns = [];
  function switchTab(id) {
    activeTab = id;
    tabBtns.forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false'));
    panelPlatforms.classList.toggle('uab-hidden', id !== 'platforms');
    panelAnalyzer.classList.toggle('uab-hidden', id !== 'analyzer');
    panelHistory.classList.toggle('uab-hidden', id !== 'history');
    panelRegistry.classList.toggle('uab-hidden', id !== 'registry');
    if (id === 'history') renderHistory();
    if (id === 'registry') renderRegistry();
    if (id === 'analyzer') runProjectAnalysis({ activateTab: false });
  }

  const PLAT_SVGS = {
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    android: '<rect x="5" y="9" width="14" height="10" rx="2"/><path d="M8 9a4 4 0 0 1 8 0M9 5l-1.5-2M15 5l1.5-2M9.5 13h.01M14.5 13h.01"/>',
    windows: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
    macos: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    linux: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
    ios: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
  };

  function makePlatBadge(platId) {
    const wrap = el('span', { class: 'uab-plat-icon', 'aria-hidden': 'true' });
    wrap.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${PLAT_SVGS[platId] || PLAT_SVGS.web}</svg>`;
    return wrap;
  }

  function buildPlatformsView() {
    panelPlatforms.innerHTML = '';
    const grid = el('div', { class: 'uab-grid' });
    const adapters = app.buildEngine.listAdapters();
    for (const a of adapters) {
      const cb = el('input', {
        type: 'checkbox',
        id: `uab-plat-${a.id}`,
        checked: selectedPlatforms.has(a.id) ? true : false,
      });
      cb.addEventListener('change', () => {
        if (cb.checked) selectedPlatforms.add(a.id);
        else selectedPlatforms.delete(a.id);
      });
      const modeText = a.id === 'ios' ? 'Xcode Kit (macOS req. for IPA)' : a.id === 'web' ? 'Built-in Verified ZIP' : 'Built-in + Native Config';
      grid.appendChild(
        el(
          'div',
          { class: 'uab-platform' },
          el('div', { class: 'uab-plat-head' }, makePlatBadge(a.id), el('label', { for: `uab-plat-${a.id}` }, a.name), cb),
          el('span', { class: `uab-mode ${a.id === 'ios' ? 'warn' : ''}` }, modeText),
          el('small', {}, `Formats: ${a.formats.join(', ')}`)
        )
      );
    }

    const actions = el(
      'div',
      { class: 'uab-actions' },
      el('button', { type: 'button', class: 'uab-btn primary', onclick: () => runSelectedBuilds('default') }, 'Run Selected Builds'),
      el('button', { type: 'button', class: 'uab-btn', onclick: () => runWebPwaQuickExport() }, 'Export Web / PWA'),
      el('button', { type: 'button', class: 'uab-btn', onclick: () => runSelectedBuilds('config') }, 'Native Configs'),
      el('button', { type: 'button', class: 'uab-btn', onclick: () => downloadReport() }, 'Build Report'),
      el('button', { type: 'button', class: 'uab-btn', onclick: () => downloadSbom() }, 'SBOM'),
      el('button', { type: 'button', class: 'uab-btn', onclick: () => exportAiDiagnostic() }, 'AI Diagnostic'),
      el('button', { type: 'button', class: 'uab-btn', onclick: () => app.buildEngine.cancel() }, 'Cancel')
    );

    const termPane = el(
      'div',
      { class: 'uab-term' },
      el(
        'div',
        { class: 'uab-term-bar' },
        el('div', { class: 'uab-term-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')),
        el('span', { class: 'uab-term-title' }, 'build-engine · output'),
        statusEl,
        el('div', { class: 'uab-term-actions' },
          el('button', { type: 'button', class: 'uab-term-btn', onclick: () => copyTextSafe(logLines.join('\n'), 'Copied build log') }, 'Copy'),
          el('button', { type: 'button', class: 'uab-term-btn', onclick: () => { logLines.length = 0; consoleEl.textContent = ''; app.logger?.clear(); statusEl.textContent = 'Log cleared'; } }, 'Clear')
        )
      ),
      progressWrap,
      consoleEl
    );

    panelPlatforms.appendChild(grid);
    panelPlatforms.appendChild(actions);
    panelPlatforms.appendChild(termPane);
  }

  async function runWebPwaQuickExport() {
    const ctx = await readLegacyUiContextAsync();
    if (!ctx.project.files.length) {
      appendLog('No project files loaded yet. Import an HTML file or click "Try an example" above first.');
      statusEl.textContent = 'Load project files first';
      return;
    }
    const { results } = await app.buildEngine.buildTargets({
      platforms: ['web'],
      project: ctx.project,
      config: ctx.config,
      profile: app.config.getActiveProfile().name,
    });
    lastResults = results;
    for (const r of results) {
      if (r.status === 'success') {
        for (const art of r.artifacts) {
          downloadBytes(art.data, art.name, art.mime);
          appendLog(`Downloaded verified artifact: ${art.name} (SHA-256: ${(art.sha256 || '').slice(0, 16)}...)`);
        }
      }
    }
    renderHistory();
  }

  async function runSelectedBuilds(mode = 'default') {
    const ctx = await readLegacyUiContextAsync();
    if (!ctx.project.files.length) {
      appendLog('No project files loaded yet. Import an HTML file, folder, or ZIP above first.');
      statusEl.textContent = 'Load project files first';
      return;
    }
    const targets = [...selectedPlatforms];
    if (!targets.length) {
      appendLog('Select at least one target platform.');
      return;
    }
    const jobs = targets.map((platformId) =>
      app.buildEngine.enqueue({
        platformId,
        project: ctx.project,
        config: ctx.config,
        profile: app.config.getActiveProfile().name,
        mode,
      })
    );
    const results = await app.buildEngine.runQueue({ parallel: false });
    lastResults = results;
    for (const r of results) {
      if (r.status === 'success') {
        for (const art of r.artifacts) {
          downloadBytes(art.data, art.name, art.mime);
        }
      }
    }
    appendLog(`Queue finished (${jobs.length} job(s)): ${results.map((r) => `${r.platformId}=${r.status}`).join(', ')}`);
    renderHistory();
  }

  function downloadReport() {
    const ctx = readLegacyUiContext();
    const report = createBuildReport({ project: ctx.project, results: lastResults, toolVersion: app.version });
    const bytes = new TextEncoder().encode(JSON.stringify(report, null, 2));
    downloadBytes(bytes, 'universal-build-report.json', 'application/json');
    const allArts = lastResults.flatMap((r) => r.artifacts || []);
    if (allArts.length) {
      downloadBytes(new TextEncoder().encode(buildChecksumList(allArts)), 'SHA256SUMS.txt', 'text/plain');
    }
    appendLog('Exported universal-build-report.json.');
  }

  async function downloadSbom() {
    const ctx = await readLegacyUiContextAsync();
    const pkgFile = ctx.project.files.find((f) => f.path.toLowerCase() === 'package.json');
    let pkgJson = null;
    if (pkgFile?.data) {
      try { pkgJson = JSON.parse(new TextDecoder().decode(pkgFile.data)); } catch { pkgJson = null; }
    }
    const sbom = generateCycloneDxSbom({ project: ctx.project, packageJson: pkgJson, toolVersion: app.version });
    downloadBytes(new TextEncoder().encode(JSON.stringify(sbom, null, 2)), 'bom.cdx.json', 'application/json');
    appendLog(`Exported CycloneDX 1.5 SBOM (${sbom.components.length} component(s)).`);
  }

  async function exportAiDiagnostic() {
    const ok = globalThis.confirm
      ? globalThis.confirm('Create a secret-redacted diagnostic JSON file locally? No data is sent to any external server.')
      : false;
    if (!ok) return;
    const ctx = await readLegacyUiContextAsync();
    const bundle = buildAiDiagnosticBundle({
      project: ctx.project,
      analysis: lastAnalysis,
      logs: logLines,
      userAuthorized: true,
    });
    downloadBytes(new TextEncoder().encode(JSON.stringify(bundle, null, 2)), 'ai-diagnostic-redacted.json', 'application/json');
    appendLog('Exported redacted AI diagnostic bundle (kept locally).');
  }

  async function runProjectAnalysis({ activateTab = true } = {}) {
    const ctx = await readLegacyUiContextAsync();
    lastAnalysis = analyzeProject(ctx.project.files, {
      name: ctx.project.name,
      appId: ctx.project.appId,
      versionName: ctx.project.versionName,
      entry: ctx.project.entry,
    });
    renderAnalyzer();
    if (activateTab) switchTab('analyzer');
    appendLog(`Analyzed ${lastAnalysis.totalFiles} file(s) (${lastAnalysis.projectType}, ${lastAnalysis.totalSizeLabel}). Findings: ${lastAnalysis.securityFindings.length} security, ${lastAnalysis.missingResources.length} missing ref(s).`);
  }

  function renderAnalyzer() {
    panelAnalyzer.innerHTML = '';
    const actions = el(
      'div',
      { class: 'uab-actions' },
      el('button', { type: 'button', class: 'uab-btn primary', onclick: () => runProjectAnalysis() }, 'Analyze Loaded Project'),
      lastAnalysis
        ? el('button', {
            type: 'button',
            class: 'uab-btn',
            onclick: () => downloadBytes(new TextEncoder().encode(JSON.stringify(lastAnalysis, null, 2)), 'project-analysis.json', 'application/json'),
          }, 'Export Analysis (.json)')
        : null,
      lastAnalysis
        ? el('button', {
            type: 'button',
            class: 'uab-btn',
            onclick: () => downloadBytes(new TextEncoder().encode(JSON.stringify(lastAnalysis.manifest, null, 2)), 'project-manifest.json', 'application/json'),
          }, 'Export Manifest (.json)')
        : null
    );
    panelAnalyzer.appendChild(actions);

    if (!lastAnalysis) {
      panelAnalyzer.appendChild(
        el('p', { class: 'uab-sub' }, 'Click "Analyze Loaded Project" (or press Alt+A) to inspect HTML/CSS/JS assets, missing resources, external dependencies, responsive checks, API compatibility, and security risks. Original files are never modified.')
      );
      return;
    }

    const r = lastAnalysis;
    const fwLabel = r.frameworkInfo?.primaryFramework
      ? `${r.frameworkInfo.primaryFramework} (${r.frameworkInfo.routing})`
      : `${r.projectType} · ${r.frameworkInfo?.routing || 'static-pages'}`;
    panelAnalyzer.appendChild(
      el(
        'div',
        { class: 'uab-grid' },
        el('div', { class: 'uab-platform' }, el('strong', {}, 'Project / Framework'), el('small', {}, `${fwLabel} · Entry: ${r.entry || 'none'}`)),
        el('div', { class: 'uab-platform' }, el('strong', {}, 'Files & Size'), el('small', {}, `${r.totalFiles} file(s) · ${r.totalSizeLabel}`)),
        el('div', { class: 'uab-platform' }, el('strong', {}, 'External URLs'), el('small', {}, `${r.externalDependencies.length} external reference(s)`)),
        el('div', { class: 'uab-platform' }, el('strong', {}, 'Security / Missing'), el('small', {}, `${r.securityFindings.length} security · ${r.missingResources.length} missing`))
      )
    );

    if (r.securityFindings.length) {
      panelAnalyzer.appendChild(el('h3', {}, 'Security Findings'));
      for (const f of r.securityFindings) {
        panelAnalyzer.appendChild(el('div', { class: `uab-finding ${f.severity === 'high' ? 'high' : ''}` }, `[${f.severity.toUpperCase()}] ${f.rule} in ${f.source}: ${f.detail}`));
      }
    } else {
      panelAnalyzer.appendChild(el('div', { class: 'uab-finding ok' }, 'No security findings detected.'));
    }

    if (r.missingResources.length) {
      panelAnalyzer.appendChild(el('h3', {}, 'Missing Local Resources'));
      for (const m of r.missingResources.slice(0, 20)) {
        panelAnalyzer.appendChild(el('div', { class: 'uab-finding' }, `${m.source} → ${m.reference}`));
      }
    }

    if (r.unsupportedApis.length) {
      panelAnalyzer.appendChild(el('h3', {}, 'Platform API Compatibility Notes'));
      for (const a of r.unsupportedApis.slice(0, 15)) {
        panelAnalyzer.appendChild(el('div', { class: 'uab-finding' }, `${a.api} (${a.source}) — limited on: ${a.platforms.join(', ')}`));
      }
    }

    if (r.responsive.issues.length) {
      panelAnalyzer.appendChild(el('h3', {}, 'Responsive Design Checks'));
      for (const issue of r.responsive.issues) {
        panelAnalyzer.appendChild(el('div', { class: 'uab-finding' }, issue));
      }
    }
  }

  function renderHistory() {
    panelHistory.innerHTML = '';
    const hist = app.buildEngine.getHistory();
    panelHistory.appendChild(
      el(
        'div',
        { class: 'uab-actions' },
        el('button', { type: 'button', class: 'uab-btn', onclick: renderHistory }, 'Refresh'),
        el('button', { type: 'button', class: 'uab-btn', onclick: () => { app.buildEngine.clearHistory(); renderHistory(); } }, 'Clear History')
      )
    );
    if (!hist.length) {
      panelHistory.appendChild(el('p', { class: 'uab-sub' }, 'No Universal Build Engine runs recorded yet.'));
      return;
    }
    const table = el('table', { class: 'uab-table' });
    table.appendChild(
      el('thead', {}, el('tr', {}, el('th', {}, 'Platform'), el('th', {}, 'Status'), el('th', {}, 'Stages'), el('th', {}, 'Duration'), el('th', {}, 'Artifacts'), el('th', {}, 'Actions')))
    );
    const tbody = el('tbody', {});
    for (const h of hist.slice(0, 25)) {
      const arts = (h.artifactSummary || []).map((a) => `${a.name} (${a.sizeLabel})`).join(', ') || h.note || h.error || '—';
      const st = h.stages;
      const stageTxt = st
        ? [st.buildStarted && 'start', st.compilationCompleted && 'compile', st.packagingCompleted && 'pack', st.artifactVerified && 'verified', st.installationTested && 'install', st.runtimeTested && 'runtime', st.releaseReady && 'release'].filter(Boolean).join(' → ')
        : '—';
      const firstSha = h.artifactSummary?.find((a) => a.sha256)?.sha256;
      const actionCell = el('td', {},
        h.status === 'failed'
          ? el('button', { type: 'button', class: 'uab-btn', style: 'min-height:32px;padding:4px 10px;font-size:.76rem', onclick: async () => { await app.buildEngine.retry(h.id); renderHistory(); } }, 'Retry')
          : null,
        firstSha
          ? el('button', { type: 'button', class: 'uab-btn', style: 'min-height:32px;padding:4px 10px;font-size:.76rem', onclick: () => copyTextSafe(firstSha, 'Copied artifact SHA-256') }, 'SHA-256')
          : (!h.error ? el('span', {}, new Date(h.finishedAt || h.createdAt).toLocaleTimeString()) : null)
      );
      tbody.appendChild(
        el(
          'tr',
          {},
          el('td', {}, h.platformName || h.platformId),
          el('td', {}, h.status.toUpperCase()),
          el('td', {}, stageTxt || '—'),
          el('td', {}, formatDuration(h.durationMs || 0)),
          el('td', {}, arts),
          actionCell
        )
      );
    }
    table.appendChild(tbody);
    panelHistory.appendChild(table);
  }

  async function renderRegistry() {
    panelRegistry.innerHTML = '';
    panelRegistry.appendChild(el('h3', {}, 'Starter Project Templates'));
    const tplGrid = el('div', { class: 'uab-grid' });
    for (const tpl of app.templates?.list() || []) {
      tplGrid.appendChild(
        el(
          'div',
          { class: 'uab-platform' },
          el('strong', {}, tpl.name),
          el('small', {}, tpl.description),
          el(
            'div',
            { class: 'uab-actions', style: 'margin:4px 0 0' },
            el(
              'button',
              {
                type: 'button',
                class: 'uab-btn primary',
                onclick: () => {
                  const full = app.templates.get(tpl.id);
                  if (loadFilesIntoLegacyApp(full.files)) {
                    appendLog(`Loaded template "${tpl.name}" (${full.files.length} file(s)) into workspace.`);
                    app.notifications?.notify(`Loaded template: ${tpl.name}`);
                  } else {
                    appendLog('Could not load into legacy workspace directly; use Download Template (.zip).', 'warn');
                  }
                },
              },
              'Load Into Workspace'
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'uab-btn',
                onclick: async () => {
                  const full = app.templates.get(tpl.id);
                  const zip = await createZip(full.files, { compress: true });
                  downloadBytes(zip, `${tpl.id}-starter.zip`, 'application/zip');
                  appendLog(`Exported starter template: ${tpl.id}-starter.zip`);
                },
              },
              'Download (.zip)'
            )
          )
        )
      );
    }
    panelRegistry.appendChild(tplGrid);

    const list = app.features ? await app.features.listAll() : [];
    const availCount = list.filter((f) => f.status === 'available' || f.status === 'ready').length;
    const cfgCount = list.filter((f) => f.status === 'config-only').length;
    const categories = ['all', ...new Set(list.map((f) => f.category || 'general'))];
    const fmtStatus = (s) => (s === 'config-only' ? 'Config only' : s === 'available' ? 'Available' : s === 'partial' ? 'Partial' : s === 'unavailable' ? 'Unavailable' : s);

    const regHead = el(
      'div',
      { class: 'uab-reg-head' },
      el('h3', { style: 'margin:0' }, 'Live Feature Registry'),
      el(
        'div',
        { class: 'uab-reg-stats' },
        el('span', { class: 'uab-cat-pill' }, `${list.length} total`),
        el('span', { class: 'uab-status-pill' }, el('span', { class: 'uab-pill-dot' }), `${availCount} available`),
        cfgCount ? el('span', { class: 'uab-status-pill warn' }, el('span', { class: 'uab-pill-dot' }), `${cfgCount} config only`) : null
      )
    );

    let activeCat = 'all';
    const searchInput = el('input', {
      type: 'search',
      class: 'uab-reg-search',
      placeholder: 'Filter capabilities, categories, or notes…',
      'aria-label': 'Filter capabilities',
    });
    const chipWrap = el('div', { class: 'uab-reg-chips', role: 'group', 'aria-label': 'Filter by category' });
    const chipBtns = [];
    const tableWrap = el('div', { class: 'uab-table-wrap' });
    const tbody = el('tbody', {});
    const table = el(
      'table',
      { class: 'uab-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Capability'), el('th', {}, 'Category'), el('th', {}, 'Status'), el('th', {}, 'Notes'))),
      tbody
    );
    tableWrap.appendChild(table);

    function drawRows() {
      const q = searchInput.value.trim().toLowerCase();
      const filtered = list.filter((f) => {
        if (activeCat !== 'all' && f.category !== activeCat) return false;
        if (q && !`${f.name} ${f.category} ${f.status} ${f.notes || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
      tbody.innerHTML = '';
      if (!filtered.length) {
        tbody.appendChild(
          el('tr', {}, el('td', { colspan: '4', class: 'uab-reg-empty' }, 'No capabilities match your filter.'))
        );
        return;
      }
      for (const f of filtered) {
        const ok = f.status === 'available' || f.status === 'ready';
        const isErr = f.status === 'unavailable';
        tbody.appendChild(
          el(
            'tr',
            {},
            el('td', { class: 'uab-col-cap' }, f.name),
            el('td', { class: 'uab-col-cat' }, el('span', { class: 'uab-cat-pill' }, f.category)),
            el('td', { class: 'uab-col-stat' }, el('span', { class: `uab-status-pill${ok ? '' : isErr ? ' err' : ' warn'}` }, el('span', { class: 'uab-pill-dot' }), fmtStatus(f.status))),
            el('td', { class: 'uab-col-notes' }, f.notes || 'Ready out of the box')
          )
        );
      }
    }

    for (const cat of categories) {
      const btn = el(
        'button',
        {
          type: 'button',
          class: `uab-reg-chip${cat === 'all' ? ' is-active' : ''}`,
          'aria-pressed': cat === 'all' ? 'true' : 'false',
          onclick: () => {
            activeCat = cat;
            chipBtns.forEach((b) => {
              const on = b.dataset.cat === cat;
              b.classList.toggle('is-active', on);
              b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            drawRows();
          },
          'data-cat': cat,
        },
        cat === 'all' ? 'All' : cat === 'qa' ? 'QA' : cat.charAt(0).toUpperCase() + cat.slice(1)
      );
      chipBtns.push(btn);
      chipWrap.appendChild(btn);
    }

    searchInput.addEventListener('input', drawRows);
    drawRows();

    panelRegistry.appendChild(regHead);
    panelRegistry.appendChild(el('div', { class: 'uab-reg-toolbar' }, searchInput, chipWrap));
    panelRegistry.appendChild(tableWrap);
  }

  const tabs = [
    { id: 'platforms', label: 'Build Targets' },
    { id: 'analyzer', label: 'Project Analyzer' },
    { id: 'history', label: 'Build History' },
    { id: 'registry', label: 'Capabilities & Templates' },
  ];
  const tabBar = el('div', { class: 'uab-tabs', role: 'tablist', 'aria-label': 'Universal App Builder sections' });
  for (const t of tabs) {
    const b = el(
      'button',
      {
        type: 'button',
        class: 'uab-tab',
        role: 'tab',
        'data-tab': t.id,
        'aria-selected': t.id === activeTab ? 'true' : 'false',
        onclick: () => switchTab(t.id),
      },
      t.label
    );
    tabBtns.push(b);
    tabBar.appendChild(b);
  }

  let activeUiMode = getSavedUiPlatform();
  const initialUi = applyUiPlatform(activeUiMode);
  const platHintEl = el('span', { class: 'uab-plat-hint', 'aria-live': 'polite' }, initialUi.meta?.hint || '');
  const platBtns = [];

  function setUiPlatformMode(mode) {
    activeUiMode = mode;
    const state = applyUiPlatform(mode);
    app.uiPlatform = state;
    platBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.uiMode === mode ? 'true' : 'false'));
    const label = state.mode === 'auto' ? `Auto → ${state.meta.label}` : state.meta.label;
    platHintEl.textContent = `${label} · ${state.meta.hint || ''} · Shortcuts: ${getShortcutLabel('u', mode)} (Builder), ${getShortcutLabel('a', mode)} (Analyze)`;
    app.events.emit('ui:platform-changed', state);
  }

  const platPillsWrap = el('div', { class: 'uab-plat-pills', role: 'group', 'aria-label': 'Interface platform style' });
  for (const p of UI_PLATFORMS) {
    const b = el(
      'button',
      {
        type: 'button',
        class: 'uab-plat-pill',
        'data-ui-mode': p.id,
        'aria-pressed': p.id === activeUiMode ? 'true' : 'false',
        onclick: () => setUiPlatformMode(p.id),
      },
      p.label
    );
    platBtns.push(b);
    platPillsWrap.appendChild(b);
  }
  const platBar = el('div', { class: 'uab-plat-bar' }, platPillsWrap, platHintEl);
  setUiPlatformMode(activeUiMode);

  function jumpToLegacyButton(id, label) {
    app.shell?.setView?.('build', { focusTop: false });
    const target = document.getElementById(id);
    if (!target) {
      appendLog(`Control #${id} not found.`);
      return;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.focus?.({ preventScroll: true });
    appendLog(`Jumped to ${label} (#${id}).`);
  }

  const quickStrip = el(
    'div',
    { class: 'uab-target-strip', role: 'navigation', 'aria-label': 'Quick jump to platform builders' },
    el('button', { type: 'button', class: 'uab-target-chip', onclick: () => jumpToLegacyButton('exeBtn', 'Windows .exe') }, 'Windows .exe / MSIX'),
    el('button', { type: 'button', class: 'uab-target-chip', onclick: () => jumpToLegacyButton('dmgBtn', 'macOS .dmg') }, 'macOS .dmg / .app'),
    el('button', { type: 'button', class: 'uab-target-chip', onclick: () => jumpToLegacyButton('linuxBtn', 'Linux .tar.gz') }, 'Linux .tar.gz'),
    el('button', { type: 'button', class: 'uab-target-chip', onclick: () => jumpToLegacyButton('buildBtn', 'Android APK') }, 'Android APK / .aab'),
    el('button', { type: 'button', class: 'uab-target-chip', onclick: () => jumpToLegacyButton('iosKit', 'iOS Xcode Kit') }, 'iOS Web / Xcode Kit'),
    el('button', { type: 'button', class: 'uab-target-chip', onclick: () => runWebPwaQuickExport() }, 'Web / PWA (.zip)')
  );

  const card = el(
    'section',
    { class: 'uab-card', 'aria-labelledby': 'uabTitle' },
    el(
      'div',
      { class: 'uab-header' },
      el(
        'div',
        {},
        el('h2', { id: 'uabTitle' }, 'Universal Cross-Platform App Builder'),
        el('p', { class: 'uab-sub' }, 'Adaptive interface for Windows, macOS, Linux, Android & iOS · centralized build engine, Web/PWA export & automatic project analyzer.')
      ),
      el('span', { class: 'uab-badge' }, `v${app.version} · 6 Platforms`)
    ),
    platBar,
    quickStrip,
    tabBar,
    panelPlatforms,
    panelAnalyzer,
    panelHistory,
    panelRegistry
  );

  mountNode.innerHTML = '';
  mountNode.appendChild(card);
  buildPlatformsView();
  renderAnalyzer();
  renderHistory();

  return {
    switchTab,
    runProjectAnalysis,
    runWebPwaQuickExport,
    focus() {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  };
}
