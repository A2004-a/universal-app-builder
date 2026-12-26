export interface ProjectFile {
  path: string;
  data: Uint8Array;
  size: number;
  type?: string;
}

export interface Project {
  id: string;
  name: string;
  appId: string;
  versionName: string;
  versionCode: number;
  entry: string;
  projectType: 'single-file-html' | 'multi-file-web' | 'unknown';
  files: ProjectFile[];
  createdAt: string;
  updatedAt: string;
}

export interface BuildArtifact {
  name: string;
  mime: string;
  data: Uint8Array;
  size?: number;
  sizeLabel?: string;
  sha256?: string | null;
  verified?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface EnvironmentStatus {
  ready: boolean;
  mode: 'builtin' | 'native' | 'config-only' | 'unavailable';
  missing: string[];
  notes?: string;
}

export interface PlatformAdapter {
  id: 'android' | 'windows' | 'macos' | 'linux' | 'ios' | 'web' | string;
  name: string;
  category: 'mobile' | 'desktop' | 'web' | string;
  formats: string[];
  requiresExternalTools?: boolean;
  externalRequirements?: string[];
  checkEnvironment?(env?: Record<string, unknown>): Promise<EnvironmentStatus> | EnvironmentStatus;
  validate?(ctx: { project: Project; config: Record<string, unknown>; log: Function }): Promise<ValidationResult> | ValidationResult;
  build(ctx: {
    project: Project;
    config: Record<string, unknown>;
    profile: string;
    mode: string;
    signal: AbortSignal;
    log: Function;
    setProgress: Function;
  }): Promise<{ status?: string; message?: string; artifacts: BuildArtifact[] }>;
  verifyArtifact?(artifact: BuildArtifact, ctx: { project: Project; config: Record<string, unknown> }): Promise<ValidationResult> | ValidationResult;
}

export interface ProjectAnalysisReport {
  projectType: 'single-file-html' | 'multi-file-web' | 'empty';
  entry: string | null;
  totalFiles: number;
  totalBytes: number;
  inventory: Record<string, string[]>;
  externalDependencies: string[];
  missingResources: Array<{ source: string; reference: string; found?: string }>;
  responsive: { hasViewport: boolean; hasMediaQueries: boolean; issues: string[] };
  unsupportedApis: Array<{ api: string; platforms: string[]; source: string }>;
  securityFindings: Array<{ severity: 'low' | 'medium' | 'high'; rule: string; source: string; detail: string }>;
  platformSuggestions: Record<string, string[]>;
  manifest: Record<string, unknown>;
}
