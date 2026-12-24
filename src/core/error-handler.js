/**
 * Centralized error handler with ring-buffer history and user-friendly diagnostics.
 */

export class ErrorHandler {
  constructor({ maxEntries = 200, events = null } = {}) {
    this._maxEntries = maxEntries;
    this._events = events;
    this._entries = [];
  }

  capture(error, context = {}) {
    const normalized = {
      id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      name: error?.name || 'Error',
      message: error?.message || String(error),
      stack: error?.stack || null,
      context,
      hint: this.suggestHint(error),
    };
    this._entries.unshift(normalized);
    if (this._entries.length > this._maxEntries) this._entries.length = this._maxEntries;
    this._events?.emit('error', normalized);
    return normalized;
  }

  suggestHint(error) {
    const msg = String(error?.message || error || '').toLowerCase();
    if (msg.includes('path traversal') || msg.includes('unsafe')) return 'Check imported file paths for ".." or absolute paths.';
    if (msg.includes('xcode') || msg.includes('macos')) return 'Final iOS/macOS signing and IPA builds require a macOS machine with Xcode and Apple credentials.';
    if (msg.includes('android_home') || msg.includes('gradle')) return 'Install Android SDK and Gradle, or use the built-in zero-SDK APK/AAB browser engine.';
    if (msg.includes('quota') || msg.includes('storage')) return 'Browser storage is full. Export a project backup and clear unused projects.';
    if (msg.includes('cancel')) return 'The build was cancelled before completion. Retry when ready.';
    return 'Check the build log for details and verify prerequisites with scripts/environment-check.js.';
  }

  list() {
    return [...this._entries];
  }

  clear() {
    this._entries = [];
  }
}
