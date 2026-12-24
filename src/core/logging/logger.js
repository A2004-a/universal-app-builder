/**
 * Structured logger with ring buffer and automatic secret redaction.
 */

import { redactSecrets } from '../../services/signing-service/signing-service.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

export class Logger {
  constructor({ level = 'info', maxEntries = 500, events = null } = {}) {
    this._level = LEVELS[level] ?? LEVELS.info;
    this._maxEntries = maxEntries;
    this._events = events;
    this._entries = [];
  }

  _write(level, message, meta = null) {
    if ((LEVELS[level] ?? 20) < this._level) return null;
    const entry = {
      time: new Date().toISOString(),
      level,
      message: redactSecrets(message),
      meta,
    };
    this._entries.push(entry);
    if (this._entries.length > this._maxEntries) this._entries.shift();
    this._events?.emit('log:entry', entry);
    return entry;
  }

  debug(msg, meta) { return this._write('debug', msg, meta); }
  info(msg, meta) { return this._write('info', msg, meta); }
  warn(msg, meta) { return this._write('warn', msg, meta); }
  error(msg, meta) { return this._write('error', msg, meta); }

  entries(level = null) {
    return level ? this._entries.filter((e) => e.level === level) : [...this._entries];
  }

  clear() {
    this._entries = [];
  }
}
