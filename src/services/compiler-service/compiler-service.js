/**
 * Compiler service facade wrapping the built-in Markdown / TypeScript / JSX compilers.
 */

export function getCompilerStatus() {
  return {
    markdown: true,
    typescript: typeof globalThis.ts?.transpileModule === 'function',
    jsx: typeof globalThis.ts?.transpileModule === 'function',
    note: typeof globalThis.ts?.transpileModule === 'function'
      ? 'TypeScript/JSX compiler loaded.'
      : 'TypeScript/JSX compiler is optional and can be loaded via Languages > Download compiler (SHA-256 verified).',
  };
}
