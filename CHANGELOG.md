# Changelog

## 0.1.0 (2026-12-26)
- **Fixed**: Mac disk images that macOS could not open; ZIP files that Finder refused; Cancel in the build queue; Option shortcuts on a Mac; stale files after an update; the command-line web export; the release script on a Mac.
- **Added**: MCP server with 33 tools (`scripts/mcp-server.js`), native Mac app, `scripts/uab.js`, `.deb`, platform cards, package tests, checks of every package in CI.
- **Interface**: four numbered steps, a side panel with a live preview and checklist, separate Settings, and pages that line up on wide screens.
- **Documents**: a short README; details moved to `docs/GUIDE.md` and older notes to `docs/HISTORY.md`.
- **Removed**: formats that were listed but never made; painted window buttons.

## 1.0.0-universal (2026-12-24)
- **Preserved**: 100% of `html-to-apk-ui-bold.html` (422 DOM IDs, 146 buttons, 126 inputs, 5 dialogs, 56 style blocks, 235 script blocks, `ApkCore`, `DEX_B64`, Windows `.exe` stub, MSIX, Linux `.tar.gz`, macOS `.app`/`.dmg`, iOS exports, MCP server, Playwright kit, self-tests).
- **Backup**: Verified SHA-256 snapshot stored at `backups/html-to-apk-ui-bold.original.html`.
- **Modularized**: Clean folder layout (`src/core/`, `src/platforms/`, `src/services/`, `src/components/`, `src/features/`, `src/styles/`, `src/utils/`, `src/hooks/`, `src/types/`, `public/`, `build/`, `scripts/`, `tests/`, `docs/`).
- **Added**:
  - Centralized `UniversalBuildEngine` (queue, progress, cancel, retry, history, strict artifact verification).
  - Independent adapters for Android, Windows, macOS, Linux, iOS, and Web/PWA.
  - Real Web/PWA exporter (`manifest.webmanifest`, offline `sw.js`, verified `.zip`).
  - Automatic Project Analyzer (single-file & multi-file projects, assets, missing refs, API checks, security scan, manifest, platform hints).
  - Native packaging templates (`build/android`, `build/windows`, `build/macos`, `build/linux`, `build/ios`).
  - Zero-dependency CLI scripts (`serve.js`, `environment-check.js`, `validate-project.js`, `build-all.js`).
  - Automated Node.js test suites (`unit`, `integration`, `e2e`, `platform`).
  - Complete Phase 1 audit reports and platform/release documentation.
