/**
 * Application composition root: registers all 6 platform adapters and exposes
 * the clean modular UniversalAppBuilder instance.
 */

import { createApplication } from './core/application.js';
import { androidAdapter } from './platforms/android/adapter.js';
import { windowsAdapter } from './platforms/windows/adapter.js';
import { macosAdapter } from './platforms/macos/adapter.js';
import { linuxAdapter } from './platforms/linux/adapter.js';
import { iosAdapter } from './platforms/ios/adapter.js';
import { webAdapter } from './platforms/web/adapter.js';

export function createUniversalApp(options = {}) {
  return createApplication({
    ...options,
    adapters: [
      webAdapter,
      androidAdapter,
      windowsAdapter,
      macosAdapter,
      linuxAdapter,
      iosAdapter,
    ],
  });
}
