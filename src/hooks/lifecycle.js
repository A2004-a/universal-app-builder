/**
 * Reusable lifecycle & build hooks for UI components and plugins.
 */

export function bindBuildProgress(events, { onStart, onProgress, onLog, onComplete, onFail, onCancel }) {
  const unsubs = [
    onStart && events.on('build:started', onStart),
    onProgress && events.on('build:progress', onProgress),
    onLog && events.on('build:log', onLog),
    onComplete && events.on('build:completed', onComplete),
    onFail && events.on('build:failed', onFail),
    onCancel && events.on('build:cancelled', onCancel),
  ].filter(Boolean);
  return () => unsubs.forEach((fn) => fn());
}

export function bindKeyboardShortcuts(shortcuts, target = globalThis.document) {
  if (!target?.addEventListener) return () => {};
  const handler = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    for (const sc of shortcuts) {
      const altOk = !!sc.alt === e.altKey;
      const ctrlOk = !!sc.ctrl === (e.ctrlKey || e.metaKey);
      const shiftOk = !!sc.shift === e.shiftKey;
      if (altOk && ctrlOk && shiftOk && e.key.toLowerCase() === sc.key.toLowerCase()) {
        e.preventDefault();
        sc.run(e);
        return;
      }
    }
  };
  target.addEventListener('keydown', handler);
  return () => target.removeEventListener('keydown', handler);
}
