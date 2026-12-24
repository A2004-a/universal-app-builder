/**
 * Reactive state store with immutable snapshots, subscriptions, and undo/redo history.
 */

export class StateStore {
  constructor(initialState = {}, { events = null, maxHistory = 50 } = {}) {
    this._state = structuredClone(initialState);
    this._events = events;
    this._maxHistory = maxHistory;
    this._undo = [];
    this._redo = [];
    this._subs = new Set();
  }

  getState() {
    return structuredClone(this._state);
  }

  setState(patch, { record = true, label = 'update' } = {}) {
    const next = typeof patch === 'function' ? patch(this.getState()) : { ...this.getState(), ...patch };
    if (record) {
      this._undo.push({ state: structuredClone(this._state), label });
      if (this._undo.length > this._maxHistory) this._undo.shift();
      this._redo = [];
    }
    this._state = structuredClone(next);
    const snap = this.getState();
    this._subs.forEach((fn) => fn(snap, label));
    this._events?.emit('state:changed', { state: snap, label });
    return snap;
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._subs.add(fn);
    return () => this._subs.delete(fn);
  }

  canUndo() {
    return this._undo.length > 0;
  }

  canRedo() {
    return this._redo.length > 0;
  }

  undo() {
    if (!this._undo.length) return this.getState();
    const prev = this._undo.pop();
    this._redo.push({ state: structuredClone(this._state), label: prev.label });
    this._state = prev.state;
    const snap = this.getState();
    this._subs.forEach((fn) => fn(snap, `undo:${prev.label}`));
    this._events?.emit('state:undo', { state: snap, label: prev.label });
    return snap;
  }

  redo() {
    if (!this._redo.length) return this.getState();
    const next = this._redo.pop();
    this._undo.push({ state: structuredClone(this._state), label: next.label });
    this._state = next.state;
    const snap = this.getState();
    this._subs.forEach((fn) => fn(snap, `redo:${next.label}`));
    this._events?.emit('state:redo', { state: snap, label: next.label });
    return snap;
  }
}
