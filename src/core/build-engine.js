/**
 * Centralized Universal Build Engine.
 *
 * Guarantees:
 * - Platform-independent orchestration over registered platform adapters
 * - Queueing, progress tracking, real-time log events, cancellation, retry, history
 * - Safe optional parallel execution
 * - Strict artifact verification: NEVER reports "success" unless the adapter finishes
 *   cleanly AND produces a verified, non-empty artifact!
 */

import { sha256Hex, formatBytes } from '../utils/bytes.js';

export const BUILD_STATES = Object.freeze({
  QUEUED: 'QUEUED',
  VALIDATING: 'VALIDATING',
  PREPARING: 'PREPARING',
  COMPILING: 'COMPILING',
  PACKAGING: 'PACKAGING',
  VERIFYING: 'VERIFYING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  BLOCKED: 'BLOCKED',
});

export class UniversalBuildEngine {
  constructor({ events = null, errorHandler = null, storage = globalThis.localStorage, maxHistory = 50 } = {}) {
    this._events = events;
    this._errorHandler = errorHandler;
    this._storage = storage || null;
    this._maxHistory = maxHistory;
    /** @type {Map<string, object>} */
    this._adapters = new Map();
    /** @type {Array<object>} */
    this._queue = [];
    /** @type {Map<string, AbortController>} */
    this._controllers = new Map();
    this._running = false;
    this._history = this._loadHistory();
  }

  registerAdapter(adapter) {
    if (!adapter || !adapter.id || typeof adapter.build !== 'function') {
      throw new Error('Platform adapter must define "id" and "build(context)"');
    }
    this._adapters.set(adapter.id, adapter);
    this._events?.emit('adapter:registered', { id: adapter.id, name: adapter.name || adapter.id });
    return adapter;
  }

  getAdapter(id) {
    return this._adapters.get(id) || null;
  }

  listAdapters() {
    return [...this._adapters.values()].map((a) => ({
      id: a.id,
      name: a.name || a.id,
      formats: a.formats || [],
      category: a.category || 'platform',
      requiresExternalTools: !!a.requiresExternalTools,
      externalRequirements: a.externalRequirements || [],
    }));
  }

  async checkAllEnvironments(env = {}) {
    const results = {};
    for (const adapter of this._adapters.values()) {
      if (typeof adapter.checkEnvironment === 'function') {
        results[adapter.id] = await adapter.checkEnvironment(env);
      } else {
        results[adapter.id] = { ready: true, mode: 'unknown', missing: [] };
      }
    }
    return results;
  }

  enqueue({ platformId, project, config = {}, profile = 'release', mode = 'default' }) {
    const adapter = this._adapters.get(platformId);
    if (!adapter) {
      throw new Error(`No build adapter registered for platform "${platformId}"`);
    }
    const job = {
      id: `job-${platformId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      platformId,
      platformName: adapter.name || platformId,
      project,
      config,
      profile,
      mode,
      status: 'queued',
      buildState: BUILD_STATES.QUEUED,
      stateTrail: [BUILD_STATES.QUEUED],
      progress: 0,
      stages: {
        buildStarted: false,
        compilationCompleted: false,
        packagingCompleted: false,
        artifactVerified: false,
        installationTested: false,
        runtimeTested: false,
        releaseReady: false,
      },
      toolchainSnapshot: {
        runtime: typeof process !== 'undefined' ? `node ${process.version}` : 'browser',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : null,
        recordedAt: new Date().toISOString(),
      },
      configSnapshot: { ...config },
      logs: [],
      artifacts: [],
      error: null,
      createdAt: new Date().toISOString(),
      startedAt: null,
      finishedAt: null,
      durationMs: 0,
    };
    this._queue.push(job);
    this._events?.emit('build:queued', job);
    return job;
  }

  getQueue() {
    return [...this._queue];
  }

  getHistory() {
    return [...this._history];
  }

  clearHistory() {
    this._history = [];
    this._saveHistory();
    this._events?.emit('build:history-cleared', {});
  }

  cancel(jobId) {
    if (!jobId) {
      for (const ctrl of this._controllers.values()) ctrl.abort();
      for (const job of this._queue) {
        if (job.status === 'queued') this._cancelQueued(job);
      }
      return true;
    }
    const ctrl = this._controllers.get(jobId);
    if (ctrl) {
      ctrl.abort();
      return true;
    }
    const job = this._queue.find((j) => j.id === jobId);
    if (job && job.status === 'queued') {
      this._cancelQueued(job);
      return true;
    }
    return false;
  }

  _cancelQueued(job) {
    job.status = 'cancelled';
    job.buildState = BUILD_STATES.CANCELLED;
    job.stateTrail.push(BUILD_STATES.CANCELLED);
    job.finishedAt = new Date().toISOString();
    this._events?.emit('build:cancelled', job);
  }

  async runQueue({ parallel = false } = {}) {
    if (this._running) {
      throw new Error('Build queue is already running');
    }
    this._running = true;
    const results = [];
    try {
      const pending = this._queue.filter((j) => j.status === 'queued');
      if (parallel) {
        const settled = await Promise.all(pending.map((job) => this._executeJob(job)));
        results.push(...settled);
      } else {
        for (const job of pending) {
          // cancel() may have been called while an earlier job was running
          results.push(job.status === 'queued' ? await this._executeJob(job) : job);
        }
      }
    } finally {
      this._running = false;
      this._queue = this._queue.filter((j) => j.status === 'queued' || j.status === 'running');
    }
    return results;
  }

  async buildTargets({ platforms, project, config = {}, profile = 'release', parallel = false }) {
    const jobs = platforms.map((platformId) => this.enqueue({ platformId, project, config, profile }));
    const results = await this.runQueue({ parallel });
    return { jobs, results };
  }

  async retry(historyOrJobId) {
    const prev = this._history.find((h) => h.id === historyOrJobId);
    if (!prev || !prev._retryInput) {
      throw new Error('Retry metadata unavailable for that build');
    }
    const job = this.enqueue(prev._retryInput);
    const [res] = await this.runQueue();
    return res;
  }

  async _executeJob(job) {
    const adapter = this._adapters.get(job.platformId);
    const controller = new AbortController();
    this._controllers.set(job.id, controller);
    const t0 = Date.now();
    job.status = 'running';
    job.startedAt = new Date().toISOString();
    job.stages.buildStarted = true;
    job.progress = 5;

    const log = (message, level = 'info') => {
      const entry = { time: new Date().toISOString(), level, message: String(message) };
      job.logs.push(entry);
      this._events?.emit('build:log', { jobId: job.id, platformId: job.platformId, ...entry });
    };

    const transition = (nextState) => {
      job.buildState = nextState;
      job.stateTrail.push(nextState);
      this._events?.emit('build:state', { jobId: job.id, platformId: job.platformId, buildState: nextState });
    };

    const setProgress = (pct, statusText) => {
      job.progress = Math.max(0, Math.min(100, Math.round(pct)));
      this._events?.emit('build:progress', { jobId: job.id, platformId: job.platformId, progress: job.progress, statusText });
    };

    this._events?.emit('build:started', job);
    log(`Starting ${job.platformName} build (profile: ${job.profile})`);

    try {
      transition(BUILD_STATES.VALIDATING);
      if (typeof adapter.validate === 'function') {
        setProgress(15, 'Validating project & configuration...');
        const validation = await adapter.validate({ project: job.project, config: job.config, log });
        if (validation && validation.valid === false) {
          throw new Error(`Validation failed: ${(validation.errors || ['Invalid configuration']).join('; ')}`);
        }
        if (validation?.warnings?.length) {
          for (const w of validation.warnings) log(`Warning: ${w}`, 'warn');
        }
      }

      if (controller.signal.aborted) throw new Error('Build cancelled');
      transition(BUILD_STATES.PREPARING);
      setProgress(25, `Preparing ${job.platformName}...`);

      transition(BUILD_STATES.COMPILING);
      setProgress(35, `Building ${job.platformName}...`);

      const output = await adapter.build({
        project: job.project,
        config: job.config,
        profile: job.profile,
        mode: job.mode,
        signal: controller.signal,
        log,
        setProgress,
      });

      if (controller.signal.aborted) throw new Error('Build cancelled');
      job.stages.compilationCompleted = true;

      // Strict verification: never mark success without real artifacts or explicit verified status
      const artifacts = Array.isArray(output?.artifacts) ? output.artifacts : [];
      if (output?.status === 'unavailable' || output?.status === 'delegated') {
        job.status = output.status;
        transition(output.status === 'unavailable' ? BUILD_STATES.BLOCKED : BUILD_STATES.COMPLETED);
        job.artifacts = artifacts;
        job.note = output.message || '';
        setProgress(100, output.message || output.status);
        log(output.message || `Build status: ${output.status}`, output.status === 'unavailable' ? 'warn' : 'info');
      } else {
        if (!artifacts.length) {
          throw new Error(`Adapter "${job.platformId}" produced no output artifacts.`);
        }
        transition(BUILD_STATES.PACKAGING);
        job.stages.packagingCompleted = true;
        const verifiedArtifacts = [];
        for (const art of artifacts) {
          if (!art.data || !art.data.length) {
            throw new Error(`Artifact "${art.name || 'unnamed'}" is empty (0 bytes).`);
          }
          const sha256 = art.sha256 || (await this._safeSha256(art.data));
          verifiedArtifacts.push({
            name: art.name,
            mime: art.mime || 'application/octet-stream',
            size: art.data.length,
            sizeLabel: formatBytes(art.data.length),
            sha256,
            data: art.data,
            verified: true,
          });
        }
        transition(BUILD_STATES.VERIFYING);
        if (typeof adapter.verifyArtifact === 'function') {
          setProgress(85, 'Verifying output artifact...');
          for (const art of verifiedArtifacts) {
            const v = await adapter.verifyArtifact(art, { project: job.project, config: job.config });
            if (v && v.valid === false) {
              throw new Error(`Artifact verification failed for "${art.name}": ${(v.errors || []).join('; ')}`);
            }
          }
        }
        job.artifacts = verifiedArtifacts;
        job.stages.artifactVerified = true;
        // Never falsely claim installationTested, runtimeTested, or releaseReady without real tests
        job.stages.releaseReady = Boolean(
          job.stages.artifactVerified && job.stages.installationTested && job.stages.runtimeTested
        );
        job.status = 'success';
        transition(BUILD_STATES.COMPLETED);
        setProgress(100, 'Build complete & verified');
        log(`Verified ${verifiedArtifacts.length} artifact(s): ${verifiedArtifacts.map((a) => `${a.name} (${a.sizeLabel})`).join(', ')}`, 'ok');
      }
    } catch (err) {
      if (controller.signal.aborted || /cancel/i.test(err?.message || '')) {
        job.status = 'cancelled';
        transition(BUILD_STATES.CANCELLED);
        job.error = 'Build cancelled by user';
        log(job.error, 'warn');
        this._events?.emit('build:cancelled', job);
      } else {
        job.status = 'failed';
        transition(BUILD_STATES.FAILED);
        job.error = err?.message || String(err);
        this._errorHandler?.capture(err, { platformId: job.platformId, jobId: job.id });
        log(`Build failed: ${job.error}`, 'error');
        this._events?.emit('build:failed', job);
      }
    } finally {
      this._controllers.delete(job.id);
      job.finishedAt = new Date().toISOString();
      job.durationMs = Date.now() - t0;
      const historyEntry = {
        id: job.id,
        platformId: job.platformId,
        platformName: job.platformName,
        status: job.status,
        buildState: job.buildState,
        stateTrail: [...job.stateTrail],
        stages: { ...job.stages },
        toolchainSnapshot: job.toolchainSnapshot,
        profile: job.profile,
        durationMs: job.durationMs,
        createdAt: job.createdAt,
        finishedAt: job.finishedAt,
        error: job.error,
        note: job.note || null,
        artifactSummary: job.artifacts.map((a) => ({ name: a.name, size: a.size, sizeLabel: a.sizeLabel, sha256: a.sha256 || null, verified: !!a.verified })),
        _retryInput: { platformId: job.platformId, project: job.project, config: job.config, profile: job.profile, mode: job.mode },
      };
      this._history.unshift(historyEntry);
      if (this._history.length > this._maxHistory) this._history.length = this._maxHistory;
      this._saveHistory();
      if (job.status === 'success') this._events?.emit('build:completed', job);
    }
    return job;
  }

  async _safeSha256(bytes) {
    try {
      return await sha256Hex(bytes);
    } catch {
      return null;
    }
  }

  _loadHistory() {
    if (!this._storage?.getItem) return [];
    try {
      const raw = this._storage.getItem('uab-build-history-v1');
      const arr = JSON.parse(raw || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  _saveHistory() {
    if (!this._storage?.setItem) return;
    try {
      const serializable = this._history.map(({ _retryInput, ...rest }) => rest);
      this._storage.setItem('uab-build-history-v1', JSON.stringify(serializable));
    } catch {
      // Ignore quota errors
    }
  }
}
