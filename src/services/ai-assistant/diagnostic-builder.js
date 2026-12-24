/**
 * Opt-in, secret-redacted AI Diagnostic Bundle Builder.
 * NEVER sends project code externally automatically — requires explicit user consent
 * and strips API keys, passwords, and tokens before building any diagnostic prompt.
 */

import { redactSecrets } from '../signing-service/signing-service.js';

export function buildAiDiagnosticBundle({ project, analysis = null, buildError = null, logs = [], userAuthorized = false }) {
  if (!userAuthorized) {
    throw new Error('Explicit user authorization is required before preparing an AI diagnostic bundle.');
  }

  const safeLogs = (logs || [])
    .slice(-40)
    .map((l) => redactSecrets(typeof l === 'string' ? l : `[${l.level}] ${l.message}`));

  return {
    schema: 'universal-app-builder/ai-diagnostic@1',
    generatedAt: new Date().toISOString(),
    redacted: true,
    projectSummary: {
      name: project?.name || 'Untitled',
      appId: project?.appId || 'unknown',
      projectType: analysis?.projectType || project?.projectType || 'unknown',
      framework: analysis?.frameworkInfo?.primaryFramework || null,
      fileCount: project?.files?.length || 0,
    },
    findings: {
      missingResources: analysis?.missingResources?.slice(0, 20) || [],
      securityFindings: (analysis?.securityFindings || []).map((f) => ({
        severity: f.severity,
        rule: f.rule,
        source: f.source,
        detail: redactSecrets(f.detail),
      })),
      unsupportedApis: analysis?.unsupportedApis?.slice(0, 15) || [],
    },
    error: buildError ? redactSecrets(String(buildError)) : null,
    recentLogs: safeLogs,
  };
}
