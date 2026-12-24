/**
 * Root Application container uniting core subsystems.
 */

import { EventManager } from './event-manager.js';
import { ConfigurationManager } from './configuration.js';
import { ErrorHandler } from './error-handler.js';
import { PluginManager } from './plugin-manager.js';
import { ProjectManager } from './project-manager.js';
import { UniversalBuildEngine } from './build-engine.js';
import { StateStore } from './state-management/store.js';
import { Logger } from './logging/logger.js';
import { NotificationService } from '../services/notification-service/notifier.js';
import { listTemplates, getTemplate } from '../features/template-manager/templates.js';
import { createDefaultFeatureRegistry } from './feature-registry.js';

export function createApplication({ config = {}, storage = globalThis.localStorage, adapters = [] } = {}) {
  const events = new EventManager();
  const logger = new Logger({ events });
  const notifications = new NotificationService({ events });
  const configuration = new ConfigurationManager(config, storage);
  const state = new StateStore({ activePlatformIds: configuration.get('defaultPlatforms', ['web', 'android']) }, { events });
  const errorHandler = new ErrorHandler({ events });
  const plugins = new PluginManager(events);
  const projects = new ProjectManager({ events });
  const buildEngine = new UniversalBuildEngine({ events, errorHandler, storage });

  for (const adapter of adapters) {
    buildEngine.registerAdapter(adapter);
  }

  const app = {
    version: '0.0.1',
    events,
    logger,
    notifications,
    config: configuration,
    state,
    errors: errorHandler,
    plugins,
    projects,
    buildEngine,
    templates: { list: listTemplates, get: getTemplate },
  };
  app.features = createDefaultFeatureRegistry(app);
  return app;
}
