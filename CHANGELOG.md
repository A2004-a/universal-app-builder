# Changelog

## 0.1.3 (2026-12-28)
- **Fixed**: exports in finished **Mac and iPhone** apps: a link to a file inside the app saved nothing, and only the last of several files was kept.
- **Fixed**: exports in finished **Android** apps: files from `data:` addresses lost their name, files that the page frees at once or guards with a security policy were lost, and `navigator.share()` dropped files. They now go to Downloads.
- **Fixed**: web apps on the iPhone Home Screen, the builder included, can save files. They use the share sheet.
- **Added**: on a phone, the builder shows a bar with **Share** and **Save again** after every export.
- **Fixed**: the file check said that download links do not work in Android and iPhone apps.

## 0.1.2 (2026-12-28)
- **Added**: the iPhone kit is now a finished Xcode project. Open `WebApp.xcodeproj`, choose your team and press Run. Before, you had to make the project yourself or install XcodeGen, and the kit from the command line had no project at all.
- **Added**: the command line and the AI assistant tools find the project's own icon, and use the app's name instead of the whole page title.
- **Added**: tests, documents and native projects that no page uses are left out, which can halve the size of an app. You see what was left out; `--keep` packs it anyway.
- **Added**: a note when a project depends on Electron or Tauri, because only its web pages are packed.
- **Fixed**: iPhone apps can use JavaScript modules, `fetch()`, WebAssembly and workers. Links to other sites open in Safari, and saved files open the share sheet.
- **Fixed**: visitors of a web app kept the old files after an update that had the same version number.
- **Fixed**: a web app in a subfolder, such as GitHub Pages, lost its styles and scripts when its paths start with `/`. This goes for both web exports. If the app only works at the root of a web address, you are told.
- **Fixed**: web apps offline: pages on hosts that forward `/index.html`, files with `#` in the name, files whose name ends in `sw.js`, video and audio in Safari, and live data that was kept forever.
- **Fixed**: two web apps on one site no longer delete each other's offline copy.
- **Fixed**: Android packages from the command line ask for the camera, microphone, location or vibration when the code uses them. Before, these never worked there.
- **Fixed**: a scripted click on a file, right after the list changed, could be lost.
- **Fixed**: files the app remembers were not loaded again when it opened in a background tab or a hidden window.
- **Fixed**: `package_verify` called a damaged `.deb`, `.msix` or `.aab` fine. Every file inside is now read and compared with its checksum.
- **Fixed**: a hidden, private or test window of the Mac app changed the size of your own window.
- **Fixed**: AI assistant tools: a page that never finishes no longer blocks every later call; a refused value stays as it was; a wrong key or selector is reported; a hidden Mac window shows up-to-date text; edits work in files with Windows line ends; a folder is not moved into itself.
- **Added**: the project check finds today's Anthropic, OpenAI, GitHub, Slack and Stripe keys.
- **Added**: `keep` in `project_settings` and `project_build`, and a note in `app_load` about what was left out.
- **Fixed**: Linux apps from the `.tar.gz` were listed under Development, and showed old files after an update.

## 0.1.1 (2026-12-27)
- **Fixed**: a React, Vue or Vite project was packed as source code, so the finished app opened blank. The finished pages in `dist`, `build`, `out` or `www` are now found and used; without them, you are told to run the build first.
- **Fixed**: folders named `dist` or `releases` inside a site, such as `vendor/bootstrap/dist`, were left out of the app without a word.
- **Fixed**: finished packages could end up inside the next build.
- **Added**: warnings for missing files, and for names with the wrong capital letters, which work on a Mac but not on Android, Linux or a website.
- **Added**: a project whose pages are in one subfolder just works; a wrong target lists the right ones.
- **Changed**: the AI assistant tools follow the same rules when they list, check, preview, load and build a project.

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
