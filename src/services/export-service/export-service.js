/**
 * Export service: SHA-256 manifest generation and build report serialization.
 */

export function buildChecksumList(artifacts = []) {
  return artifacts
    .filter((a) => a.sha256)
    .map((a) => `${a.sha256}  ${a.name}`)
    .join('\n') + '\n';
}

export function createBuildReport({ project, results = [], toolVersion = '0.0.1' }) {
  return {
    schema: 'universal-app-builder/build-report@1',
    tool: 'Universal App Builder',
    toolVersion,
    generatedAt: new Date().toISOString(),
    project: project
      ? {
          name: project.name,
          appId: project.appId,
          versionName: project.versionName,
          versionCode: project.versionCode,
          projectType: project.projectType,
          fileCount: project.files?.length || 0,
        }
      : null,
    targets: results.map((r) => ({
      platformId: r.platformId,
      status: r.status,
      durationMs: r.durationMs,
      error: r.error || null,
      note: r.note || null,
      artifacts: (r.artifacts || []).map((a) => ({
        name: a.name,
        size: a.size,
        sha256: a.sha256 || null,
        verified: !!a.verified,
      })),
    })),
  };
}
