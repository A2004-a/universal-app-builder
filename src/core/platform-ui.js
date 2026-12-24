/**
 * Platform-aware UI detection & adaptive chrome controller.
 * Adapts visual styling, touch ergonomics, safe areas, and shortcut labels for:
 *   windows | macos | linux | android | ios
 * Users can keep "auto" or manually preview/lock any platform interface style.
 */

export const UI_PLATFORMS = Object.freeze([
  { id: 'auto', label: 'Auto', shortLabel: 'Auto', shortcutMod: 'Ctrl', touch: false },
  { id: 'windows', label: 'Windows', shortLabel: 'Win', shortcutMod: 'Ctrl', touch: false, hint: 'Fluent design · Win 11 Mica surfaces · Ctrl shortcuts' },
  { id: 'macos', label: 'macOS', shortLabel: 'Mac', shortcutMod: '⌘', touch: false, hint: 'Frosted vibrancy · SF typography · ⌘ shortcuts' },
  { id: 'linux', label: 'Linux', shortLabel: 'Linux', shortcutMod: 'Ctrl', touch: false, hint: 'Adwaita-inspired flat clarity · crisp borders · Ctrl shortcuts' },
  { id: 'android', label: 'Android', shortLabel: 'Android', shortcutMod: 'Ctrl', touch: true, hint: 'Material You tonal surfaces · 48px touch targets · safe-area ready' },
  { id: 'ios', label: 'iOS', shortLabel: 'iOS', shortcutMod: '⌘', touch: true, hint: 'HIG grouped cards · frosted glass · notch safe-area ready' },
]);

const VALID_MODES = new Set(UI_PLATFORMS.map((p) => p.id));
const UI_PLATFORM_STORAGE_KEY = 'uab-ui-platform';

export function detectHostUiPlatform(nav = globalThis.navigator) {
  const ua = String(nav?.userAgent || '').toLowerCase();
  const platform = String(nav?.userAgentData?.platform || nav?.platform || '').toLowerCase();
  const maxTouch = Number(nav?.maxTouchPoints || 0);

  if (/iphone|ipad|ipod/.test(ua) || (platform.includes('mac') && maxTouch > 1)) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (platform.includes('win') || ua.includes('windows')) return 'windows';
  if (platform.includes('mac') || ua.includes('mac os x') || ua.includes('macintosh')) return 'macos';
  if (platform.includes('linux') || ua.includes('linux') || ua.includes('x11')) return 'linux';
  return 'windows';
}

export function getSavedUiPlatform(storage = globalThis.localStorage) {
  try {
    const v = storage?.getItem?.(UI_PLATFORM_STORAGE_KEY);
    return VALID_MODES.has(v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function resolveUiPlatform(mode = 'auto', nav = globalThis.navigator) {
  if (mode && mode !== 'auto' && VALID_MODES.has(mode)) return mode;
  return detectHostUiPlatform(nav);
}

export function getShortcutLabel(key, mode = 'auto', nav = globalThis.navigator) {
  const resolved = resolveUiPlatform(mode, nav);
  const meta = UI_PLATFORMS.find((p) => p.id === resolved) || UI_PLATFORMS[1];
  return resolved === 'macos' || resolved === 'ios' ? `⌥+${key.toUpperCase()}` : `Alt+${key.toUpperCase()}`;
}

export function applyUiPlatform(mode = 'auto', { doc = globalThis.document, nav = globalThis.navigator, storage = globalThis.localStorage, persist = true } = {}) {
  const safeMode = VALID_MODES.has(mode) ? mode : 'auto';
  const resolved = resolveUiPlatform(safeMode, nav);
  const meta = UI_PLATFORMS.find((p) => p.id === resolved) || UI_PLATFORMS[1];

  if (persist && storage?.setItem) {
    try { storage.setItem(UI_PLATFORM_STORAGE_KEY, safeMode); } catch { /* ignore storage limits */ }
  }

  if (doc?.documentElement) {
    doc.documentElement.dataset.uiPlatform = resolved;
    doc.documentElement.dataset.uiPlatformMode = safeMode;
    doc.documentElement.dataset.uiTouch = meta.touch ? 'true' : 'false';
  }

  return { mode: safeMode, resolved, meta };
}
