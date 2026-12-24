/**
 * Signing credential guard — ensures secrets are supplied via environment variables
 * or runtime prompts, never hardcoded in project source code.
 */

export function inspectSigningEnv(env = {}) {
  return {
    android: {
      hasKeystore: Boolean(env.ANDROID_KEYSTORE_PATH),
      hasStorePass: Boolean(env.ANDROID_KEYSTORE_PASSWORD),
      hasKeyAlias: Boolean(env.ANDROID_KEY_ALIAS),
      hasKeyPass: Boolean(env.ANDROID_KEY_PASSWORD),
    },
    windows: {
      hasCertificate: Boolean(env.WIN_CSC_LINK || env.WINDOWS_CERT_PATH),
      hasPassword: Boolean(env.WIN_CSC_KEY_PASSWORD || env.WINDOWS_CERT_PASSWORD),
    },
    apple: {
      hasDeveloperId: Boolean(env.APPLE_ID || env.CSC_LINK),
      hasTeamId: Boolean(env.APPLE_TEAM_ID),
      hasAppPassword: Boolean(env.APPLE_APP_SPECIFIC_PASSWORD),
    },
  };
}

export function redactSecrets(text) {
  return String(text || '')
    .replace(/(password|secret|token|keypass|storepass)\s*[:=]\s*['"]?[^\s'"]+/gi, '$1=***REDACTED***');
}
