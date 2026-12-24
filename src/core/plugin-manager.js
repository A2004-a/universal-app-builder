/**
 * Extensible plugin manager for platform adapters, analyzers, and build hooks.
 */

export class PluginManager {
  constructor(events = null) {
    this._events = events;
    this._plugins = new Map();
  }

  register(plugin) {
    if (!plugin || !plugin.id) {
      throw new Error('Plugin must have a unique "id" property');
    }
    if (this._plugins.has(plugin.id)) {
      throw new Error(`Plugin "${plugin.id}" is already registered`);
    }
    this._plugins.set(plugin.id, plugin);
    this._events?.emit('plugin:registered', { id: plugin.id, name: plugin.name || plugin.id });
    return plugin;
  }

  unregister(id) {
    const existed = this._plugins.delete(id);
    if (existed) this._events?.emit('plugin:unregistered', { id });
    return existed;
  }

  get(id) {
    return this._plugins.get(id) || null;
  }

  list() {
    return [...this._plugins.values()];
  }

  async runHook(hookName, payload) {
    let current = payload;
    for (const plugin of this._plugins.values()) {
      if (typeof plugin[hookName] === 'function') {
        const result = await plugin[hookName](current);
        if (result !== undefined) current = result;
      }
    }
    return current;
  }
}
