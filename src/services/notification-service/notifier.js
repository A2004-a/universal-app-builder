/**
 * Unified notification service bridging EventManager and optional browser toast UI.
 */

export class NotificationService {
  constructor({ events = null } = {}) {
    this._events = events;
    this._history = [];
  }

  notify(message, { level = 'info', durationMs = 3500 } = {}) {
    const item = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      message: String(message),
      level,
      time: new Date().toISOString(),
      durationMs,
    };
    this._history.unshift(item);
    if (this._history.length > 50) this._history.length = 50;
    this._events?.emit('notification', item);
    const toast = globalThis.document?.getElementById('toast');
    if (toast) {
      toast.textContent = item.message;
      toast.classList.add('show');
      setTimeout(() => toast.classList.remove('show'), durationMs);
    }
    return item;
  }

  list() {
    return [...this._history];
  }
}
