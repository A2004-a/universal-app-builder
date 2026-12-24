/**
 * Project Manager supporting both single-file HTML projects and multi-file web projects.
 * Always preserves original files and supports immutable snapshots before restructuring.
 */

import { normalizePosixPath, isSafeRelativePath, slugify } from '../utils/path-safety.js';
import { toBytes, formatBytes } from '../utils/bytes.js';

export class ProjectManager {
  constructor({ events = null } = {}) {
    this._events = events;
    this._projects = new Map();
    this._activeId = null;
    this._backups = new Map();
  }

  createProject(meta = {}, files = []) {
    const id = meta.id || `proj-${Date.now()}-${slugify(meta.name || 'app')}`;
    const normalizedFiles = this._normalizeFiles(files);
    const projectType = this.detectProjectType(normalizedFiles);
    const entry = this.detectEntry(normalizedFiles, meta.entry);
    const project = {
      id,
      name: meta.name || 'Untitled App',
      appId: meta.appId || `com.example.${slugify(meta.name || 'app').replace(/-/g, '')}`,
      versionName: meta.versionName || '1.0.0',
      versionCode: Number(meta.versionCode) || 1,
      entry,
      projectType,
      files: normalizedFiles,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this._projects.set(id, project);
    this._activeId = id;
    this._events?.emit('project:created', project);
    return project;
  }

  _normalizeFiles(files) {
    const out = [];
    for (const f of files || []) {
      const rawPath = f.path || f.name || '';
      if (!isSafeRelativePath(rawPath)) {
        throw new Error(`Refused unsafe project file path: "${rawPath}"`);
      }
      const path = normalizePosixPath(rawPath);
      const data = f.data !== undefined ? toBytes(f.data) : toBytes('');
      out.push({ path, data, size: data.length, type: f.type || '' });
    }
    return out;
  }

  detectProjectType(files) {
    const htmls = files.filter((f) => /\.html?$/i.test(f.path));
    if (files.length === 1 && htmls.length === 1) return 'single-file-html';
    if (htmls.length >= 1) return 'multi-file-web';
    return 'unknown';
  }

  detectEntry(files, preferred) {
    if (preferred && files.some((f) => f.path.toLowerCase() === preferred.toLowerCase())) {
      return files.find((f) => f.path.toLowerCase() === preferred.toLowerCase()).path;
    }
    const indexRoot = files.find((f) => /^index\.html?$/i.test(f.path));
    if (indexRoot) return indexRoot.path;
    const anyIndex = files.find((f) => /(^|\/)index\.html?$/i.test(f.path));
    if (anyIndex) return anyIndex.path;
    const anyHtml = files.find((f) => /\.html?$/i.test(f.path));
    return anyHtml ? anyHtml.path : 'index.html';
  }

  createBackup(projectId = this._activeId) {
    const proj = this._projects.get(projectId);
    if (!proj) throw new Error(`Project not found: ${projectId}`);
    const snapshot = {
      projectId,
      takenAt: new Date().toISOString(),
      files: proj.files.map((f) => ({ path: f.path, data: new Uint8Array(f.data), size: f.size, type: f.type })),
      meta: { name: proj.name, appId: proj.appId, versionName: proj.versionName, versionCode: proj.versionCode, entry: proj.entry },
    };
    const list = this._backups.get(projectId) || [];
    list.unshift(snapshot);
    this._backups.set(projectId, list.slice(0, 10));
    this._events?.emit('project:backup', { projectId, takenAt: snapshot.takenAt });
    return snapshot;
  }

  restoreBackup(projectId = this._activeId, index = 0) {
    const list = this._backups.get(projectId);
    const snap = list?.[index];
    if (!snap) throw new Error(`No backup found for project ${projectId} at index ${index}`);
    const proj = this._projects.get(projectId);
    Object.assign(proj, snap.meta, {
      files: snap.files.map((f) => ({ path: f.path, data: new Uint8Array(f.data), size: f.size, type: f.type })),
      updatedAt: new Date().toISOString(),
    });
    this._events?.emit('project:restored', { projectId, takenAt: snap.takenAt });
    return proj;
  }

  getActive() {
    return this._activeId ? this._projects.get(this._activeId) || null : null;
  }

  get(id) {
    return this._projects.get(id) || null;
  }

  list() {
    return [...this._projects.values()].map((p) => ({
      id: p.id,
      name: p.name,
      appId: p.appId,
      projectType: p.projectType,
      entry: p.entry,
      fileCount: p.files.length,
      totalSize: p.files.reduce((sum, f) => sum + f.size, 0),
      totalSizeLabel: formatBytes(p.files.reduce((sum, f) => sum + f.size, 0)),
      updatedAt: p.updatedAt,
    }));
  }

  generateManifest(project) {
    const p = project || this.getActive();
    if (!p) throw new Error('No active project');
    return {
      schema: 'universal-app-builder/project-manifest@1',
      name: p.name,
      appId: p.appId,
      versionName: p.versionName,
      versionCode: p.versionCode,
      projectType: p.projectType,
      entry: p.entry,
      fileCount: p.files.length,
      totalBytes: p.files.reduce((sum, f) => sum + f.size, 0),
      files: p.files.map((f) => ({ path: f.path, size: f.size })),
      generatedAt: new Date().toISOString(),
    };
  }
}
