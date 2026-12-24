![Universal App Builder](./public/icons/logo-lockup.svg)

# Universal Cross-Platform App Builder

![Version](https://img.shields.io/badge/version-v0.0.1-1c5fd0)
![Platforms](https://img.shields.io/badge/platforms-Android%20%7C%20Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20iOS%20%7C%20Web-6540d8)
![Tests](https://img.shields.io/badge/tests-46%2F46%20passing-3ddc84)
![License](https://img.shields.io/badge/license-MIT-0f172a)

A modular, zero-dependency, cross-platform application builder that transforms HTML, CSS, JS, and web projects into **Android (APK/AAB)**, **Windows (EXE/MSIX)**, **macOS (DMG/.app)**, **Linux (tar.gz)**, **iOS (Web App/Xcode Kit)**, and **Web/PWA** packages — running directly in your browser (even offline) and via Node.js CLI.

## Downloads (v0.0.1)

Click any link below to download the verified release package directly from [GitHub Releases v0.0.1](https://github.com/A2004-a/universal-app-builder/releases/tag/v0.0.1):

| Platform | Format | Size | Download | Verification & Notes |
| --- | --- | ---: | :---: | --- |
| **Android** | Signed APK (v2) | 1.27 MB | [Download `.apk`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1.apk) | 512px + adaptive icon (v26) + `#0c0f15` `windowBackground` · `verifyApk` v2 PASS |
| **Android** | Signed AAB (JAR v1) | 1.28 MB | [Download `.aab`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1.aab) | 512px + **adaptive icon (v26)** + `targetSdk 36` · `verifyJar` PASS (upload keystore for Play Store) |
| **Windows** | Recommended ZIP Bundle | 1016.5 KB | [Download `win-x64.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-win-x64.zip) | `.exe` + **`Unblock and Open.cmd`** + SHA-256 PowerShell README (extract first!) |
| **Windows** | Portable EXE (x64) | 2.39 MB | [Download `.exe`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-win-x64.exe) | Fixed `__cfg` + PE checksum + `file://` bundle + real 16–256px icons · unsigned |
| **Windows** | Store MSIX (x64) | 2.43 MB | [Download `.msix`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-win-x64.msix) | Fixed `App.exe` + real opaque 44/50/150px icons · unsigned for Partner Center |
| **macOS** | Disk Image (UDIF HFS+) | 2.54 MB | [Download `.dmg`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-macos.dmg) | HIG squircle `.icns` + Retina 512px `.VolumeIcon.icns` + bg + `.DS_Store` · `verifyDmg` 0 problems |
| **macOS** | App Bundle (`.app.zip`) | 2.06 MB | [Download `.app.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-macos-app.zip) | POSIX `0o755`/`0o644` modes + 11-chunk Retina `.icns` + `Info.plist` v0.0.1 · unsigned |
| **Linux** | Portable `.tar.gz` | 1.14 MB | [Download `.tar.gz`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-linux-x64.tar.gz) | Real 512px icon + `StartupWMClass` `.desktop` + `run.sh`, `install.sh`, `uninstall.sh` |
| **Web / PWA** | Installable PWA (`.zip`) | 1.19 MB | [Download `pwa.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-pwa.zip) | Real 192/512px maskable icons + `manifest.webmanifest` + `sw.js` |
| **iOS** | Xcode / Capacitor Kit | 1.99 MB | [Download `ios-kit.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/universal-app-builder-v0.0.1-ios-kit.zip) | Full `AppIcon.appiconset` (120–1024px opaque RGB) + `Contents.json` + touch-icon link (`.ipa` requires macOS + Xcode) |
| **Checksums** | SHA-256 Digest List | — | [SHA256SUMS.txt](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/SHA256SUMS.txt) | Verify download integrity |
| **Manifest** | Release Metadata JSON | — | [release-manifest.json](https://github.com/A2004-a/universal-app-builder/releases/download/v0.0.1/release-manifest.json) | Machine-readable build verification metadata |

> **Platform Signing Note:** iOS `.ipa` builds and macOS code signing/notarization require macOS with Xcode and Apple Developer credentials. Windows Authenticode signing and Google Play Store uploads require your own certificates/keystore.

### First-Launch Security Warnings & Official Fixes (All Platforms)

| Platform | Typical Warning / Error | Cause | Official Fix |
| --- | --- | --- | --- |
| **Windows** (`.exe` / `.zip`) | *"These files can't be opened"* / *"Your Internet security settings prevented..."* or SmartScreen | Mark-of-the-Web (`Zone.Identifier`) on unsigned downloaded files | Right-click file → **Properties** → tick **Unblock** → **OK** (or PowerShell `Unblock-File -LiteralPath ".\file.exe"`). For SmartScreen: **More info → Run anyway**. Permanent fix: Authenticode code signing (`signtool`). |
| **Windows** (`.msix`) | *"Publisher certificate could not be verified"* | `.msix` is unsigned for Partner Center | Upload to Microsoft Store Partner Center, or sign with your own trusted certificate + enable Windows Developer Mode for sideloading. |
| **macOS** (`.dmg` / `.app.zip`) | *"App is damaged"* / *"Developer cannot be verified"* | Gatekeeper `com.apple.quarantine` on unsigned downloads | macOS 15+: **System Settings → Privacy & Security → Open Anyway**. All macOS versions: `xattr -cr "/Applications/Universal App Builder.app"`. Permanent fix: Apple Developer ID signing + notarization. |
| **Linux** (`.tar.gz`) | *"Permission denied"* / *"Untrusted application launcher"* | Missing `+x` bit or untrusted `.desktop` file | Run `chmod +x run.sh install.sh uninstall.sh` (or `./install.sh`, which marks the `.desktop` entry trusted). On GNOME/Ubuntu desktop icons: right-click → **Allow Launching**. |
| **Android** (`.apk`) | *"Unknown apps"* / **Play Protect** warning / *"App not installed"* | Unsigned by Google Play / different signing key | Allow **Install unknown apps**, tap **More details → Install anyway** for dev-key builds. Uninstall any older copy signed with a different key before reinstalling. |
| **Android** (`.aab`) | Cannot install `.aab` on phone | `.aab` is a Store bundle, not an installer | Install the `.apk` on phones. Upload `.aab` only to **Google Play Console**. |
| **iOS** (`ios-kit.zip`) | No `.ipa` / *"Untrusted Developer"* | Apple requires macOS + Xcode + Developer account | On Windows/Linux, host `www/` over HTTPS → Safari → **Share → Add to Home Screen**. After Xcode sideloading: **Settings → General → VPN & Device Management → Trust**. |
| **Web / PWA** (`pwa.zip`) | CORS / `sw.js` error when opened directly | Browsers block manifests & Service Workers on `file://` | Serve over `http://localhost` (`python -m http.server 8000` or `npx serve .`) or deploy to HTTPS. |

## Screenshots

### Desktop Workspace (Windows 11 Fluent Shell)
![Universal App Builder Desktop](./public/screenshots/desktop-home.png)

### Universal Cross-Platform Engine & Platform Switcher
![Universal Cross-Platform Builder Panel](./public/screenshots/universal-panel.png)

### Mobile Responsive Interface
<img src="./public/screenshots/mobile-home.png" alt="Universal App Builder Mobile" width="340">

## Quick Start

```bash
# 1. Start the modular app locally (zero npm install required)
node scripts/serve.js

# 2. Check available platform toolchains honestly
node scripts/environment-check.js

# 3. Validate modular architecture, DOM parity, and configs
node scripts/validate-project.js

# 4. Run automated unit, integration, e2e, and platform tests
npm test

# 5. Run CLI build (real Web/PWA ZIP + native platform configs + build report)
node scripts/build-all.js --targets=web,android,windows,macos,linux,ios --config-only
```

Open `http://127.0.0.1:4173/` in your browser. All original HTML-to-APK tools remain available at the top, and the new **Universal Cross-Platform App Builder** studio panel sits below (`Alt+U` to jump, `Alt+A` to run Project Analyzer).

## Supported Platforms

| Platform | Built-in Browser Engine | Native Packaging Templates | Requirements for Final Signed Release |
| --- | --- | --- | --- |
| **Android** | Signed APK (v2) & `.aab` (JAR v1), Play Project `.zip` | `build/android/capacitor.config.json` | Android SDK, Gradle, upload keystore via env vars |
| **Windows** | Portable `.exe` stub packer, `.msix`, `.zip` bundle | `build/windows/electron-builder.json` | Electron Builder / NSIS / WiX / MakeAppx & Authenticode cert |
| **macOS** | `.app` in `.zip`, compressed UDIF `.dmg` + verifier | `build/macos/electron-builder.json` & entitlements | macOS host, Apple Developer ID cert, `notarytool` |
| **Linux** | `.tar.gz` launcher + `.desktop` entry | `build/linux/electron-builder.json` | Linux host or Docker for AppImage/DEB/RPM/Flatpak/Snap |
| **iOS** | Web App `.zip`, Xcode Kit `.zip` | `build/ios/capacitor.config.json` | **macOS + Xcode + Apple Developer account** (required for IPA/signing) |
| **Web / PWA** | Static HTML, `manifest.webmanifest`, offline `sw.js`, `.zip` | CLI `scripts/build-all.js --targets=web` | None (HTTPS recommended for Service Workers) |

## Repository Layout

- `index.html` — Clean modular entry HTML (all 422+ original DOM IDs preserved)
- `manifest.webmanifest` & `sw.js` — Installable offline-first PWA manifest & service worker (zero 404s)
- `public/` — Extracted static icons (`header-logo.png`, `favicon.svg`, `logo-lockup.svg`, `generated/`) & `screenshots/`
- `src/core/` — Native app shell (`app-shell.js`), platform UI switcher (`platform-ui.js`), event bus, configuration manager, error handler, plugin manager, project manager, Universal Build Engine, bootstrap
- `src/platforms/` — Independent adapters for `android` (including extracted `apk-core.js` & `dex-payload.js`), `windows`, `macos`, `linux`, `ios`, `web`
- `src/services/` — Automatic project analyzer, file, compiler, signing guard, export, and build services
- `src/components/universal-panel/` — Unified multi-platform UI panel
- `src/features/legacy-app/` — Preserved main app controller & pure-JS binary packagers
- `src/features/enhancements/` — Preserved 200+ incremental feature & UI enhancement layers
- `src/styles/` — Base CSS, layout patches, enhancements, UI bold theme, Universal Builder, platform UI (`06-platform-ui.css`), and native app shell (`07-native-app-shell.css`)
- `src/utils/` — Byte/CRC32/SHA-256 helpers, path safety validator, pure-JS ZIP builder/reader
- `src/hooks/` & `src/types/` — Lifecycle hooks, TypeScript declarations, extraction manifest
- `build/` — Native packaging templates (`android`, `windows`, `macos`, `linux`, `ios`)
- `scripts/` — `serve.js`, `environment-check.js`, `validate-project.js`, `build-all.js`, `build-packages.js`
- `tests/` — `unit/`, `integration/`, `regression/`, `security/`, `e2e/`, `platform/`
- `docs/audit/` — Machine-readable `feature-inventory.json` (all prose documentation consolidated into this `README.md`)

## Complete Documentation Index

- [Installation Guide](#installation-guide)
- [Development Guide](#development-guide)
- [Universal Build Guide](#universal-build-guide)
- [Android Build Guide](#android-build-guide)
- [Windows Build Guide](#windows-build-guide)
- [macOS Build Guide](#macos-build-guide)
- [Linux Build Guide](#linux-build-guide)
- [iOS Build Guide](#ios-build-guide)
- [Security Policy & Architecture](#security-policy-architecture)
- [Troubleshooting](#troubleshooting)
- [Release Checklist](#release-checklist)
- [Known Limitations](#known-limitations)
- [Test Report](#test-report)
- [Implementation Tracker — Universal App Builder v2.0](#implementation-tracker-universal-app-builder-v20)
- [Changelog](#changelog)
- [Feature Gap Analysis — Universal App Builder](#feature-gap-analysis-universal-app-builder)
- [Feature Migration Matrix](#feature-migration-matrix)
- [Project Audit — HTML to APK (`html-to-apk-ui-bold.html`)](#project-audit-html-to-apk-html-to-apk-ui-boldhtml)
- [Existing Features Inventory](#existing-features-inventory)
- [Detailed Feature Inventory](#detailed-feature-inventory)
- [Feature Dependency Graph](#feature-dependency-graph)
- [Existing Architecture (Baseline Monolith vs Extracted Core)](#existing-architecture-baseline-monolith-vs-extracted-core)
- [Architecture Analysis](#architecture-analysis)
- [Dependency Report](#dependency-report)
- [Platform Compatibility Matrix](#platform-compatibility-matrix)
- [Platform Audit](#platform-audit)
- [Security Audit](#security-audit)
- [Performance Audit](#performance-audit)
- [Testing Baseline](#testing-baseline)
- [Migration Plan — Single File to Universal Cross-Platform App Builder](#migration-plan-single-file-to-universal-cross-platform-app-builder)
- [Migration Roadmap](#migration-roadmap)

---

## Installation Guide

#### Requirements

- **Core App (Browser)**: Any modern Chromium, Firefox, or Safari browser (supports Web Crypto API, `CompressionStream`, Canvas, IndexedDB).
- **CLI, Server & Tests**: Node.js `>= 20` (tested on `v26.5.0`). **Zero `npm install` packages required.**

#### Running Locally

```bash
# Start the local static server (http://127.0.0.1:4173/)
node scripts/serve.js

# Custom port
PORT=8080 node scripts/serve.js
```

#### Optional Native Packaging Toolchains

Install only the tools needed for your target store release:
- **Android Native**: JDK 17/21, Android SDK (`ANDROID_HOME`), Gradle, Capacitor CLI
- **Windows Native**: Electron Builder, NSIS, WiX Toolset, Windows SDK (`makeappx`, `signtool`)
- **macOS Native**: macOS host, Xcode CLT, Apple Developer ID certificate, `notarytool`
- **Linux Native**: Linux host or Docker with `appimagetool`, `dpkg`, `rpmbuild`, `flatpak-builder`, `snapcraft`
- **iOS Native**: macOS host, Xcode, Apple Developer Program account

Run `node scripts/environment-check.js` at any time to see exact detected tool availability.

---

## Development Guide

#### Architecture Rules

1. **Never delete or break legacy functionality**: Keep all 422 original DOM IDs in `index.html` and maintain load order for `src/platforms/android/apk-core.js`, `dex-payload.js`, `src/features/legacy-app/app-controller.js`, and `src/features/enhancements/*`.
2. **Never hardcode signing credentials**: Use environment variables documented in `.env.example`.
3. **Never fake build success**: All Universal Build Engine adapters must produce non-empty verified artifacts or return `delegated` / `unavailable` honestly.
4. **Validate every change**: Run `node scripts/validate-project.js` and `npm test`.

#### Adding a New Platform Adapter

Implement the `PlatformAdapter` contract in `src/types/contracts.d.ts`:
- `id`, `name`, `category`, `formats`
- `checkEnvironment(env)`
- `validate({ project, config, log })`
- `build({ project, config, profile, mode, signal, log, setProgress })`
- `verifyArtifact(artifact, ctx)`

Register the adapter inside `src/app.js`.

#### Test Commands

- `npm test` — All suites
- `npm run test:unit` — Core, security, analyzer, and pure-JS `ApkCore` signing tests
- `npm run test:integration` — Backup hash, 422 DOM ID parity, structure validation, no hardcoded secrets
- `npm run test:e2e` — HTTP server 200 OK checks, MIME types, security headers, path traversal defense
- `npm run test:platform` — All 6 adapters, Web/PWA ZIP export, native config generation, environment honesty

---

## Universal Build Guide

#### Workflow

`Project Import (Single HTML or Multi-file / ZIP)` → `Analyze Project (Alt+A)` → `Select Platforms` → `Configure & Validate` → `Build & Verify` → `Export Report & SHA256SUMS.txt`

#### Browser Builds (Zero External Tools)
1. Start `node scripts/serve.js` and open `http://127.0.0.1:4173/`.
2. Import a single `.html` file, multi-file folder, or `.zip` (or click **Try an example**).
3. Use any original build button (`Build APK`, `Make .aab`, `Windows app (.exe)`, `Microsoft Store (.msix)`, `Linux app (.tar.gz)`, `Mac app (.app in .zip)`, `Mac disk image (.dmg)`, `iOS web app (.zip)`, `Xcode kit (.zip)`).
4. Or use the **Universal Cross-Platform App Builder** panel below to export a verified **Web / PWA (.zip)**, export native packaging configs, queue targets, inspect logs, and download `universal-build-report.json` + `SHA256SUMS.txt`.

#### CLI Builds

```bash
# Real Web/PWA export + native config JSONs + analysis & build report
node scripts/build-all.js --targets=web,android,windows,macos,linux,ios --config-only

# Web/PWA only
npm run build:web
```

All outputs are written to `dist/` alongside `analysis-report.json`, `build-report.json`, and `SHA256SUMS.txt`.

---

## Android Build Guide

#### Option 1: Built-in Zero-SDK Engine (Ready Now)
- **Signed APK**: Pure-JS `ApkCore` + `DEX_B64` generates AXML `AndroidManifest.xml`, `resources.arsc`, adaptive icon XML, ZIP alignment, X.509 cert, and APK Signature Scheme v2 — verified before download.
- **AAB (Android App Bundle)**: Generates protobuf XML/resources `.aab` signed with JAR v1 signing and verified.
- **Google Play Project `.zip`**: Generates a complete Gradle/Java WebView Android project ready for Android Studio.

#### Option 2: Native Capacitor / Gradle Pipeline
1. Export config via `build/android/capacitor.config.json` (or Universal Panel `mode=config`).
2. Ensure JDK 17/21, Android SDK (`ANDROID_HOME`), and Gradle are installed.
3. Supply signing credentials strictly via environment variables:
   - `ANDROID_KEYSTORE_PATH`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
4. Verify package ID is not `com.example.*`, increment `versionCode`, and confirm target SDK meets current Google Play requirements.
5. **Never** commit `.jks`, `.keystore`, or passwords to git.

---

## Windows Build Guide

#### Option 1: Built-in Browser Packager (Ready Now)
- **Portable `.exe`**: Injects icons, version info, manifest, and PE checksum into the embedded stub executable and packs your web project (with automatic `file://` path rewriting).
- **Shareable `.zip`**: Bundles `.exe` + README + Unblock helper `.cmd`.
- **Microsoft Store `.msix`**: Generates MSIX manifest, blockmap, content types, and Partner Center icons.

#### Option 2: Native Electron Builder Pipeline
Use `build/windows/electron-builder.json` to target:
- `nsis` (`x64`, `arm64`) — full installer & uninstaller
- `msi` (`x64`) — enterprise installer
- `portable` (`x64`) — single executable
- `appx` (`x64`) — Microsoft Store submission

For code signing, set `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` via environment variables (never hardcoded).

---

## macOS Build Guide

#### Option 1: Built-in Browser Packager (Ready Now)
- **`.app` in `.zip`**: Generates macOS app bundle with launcher script and `.icns` icon.
- **`.dmg` Disk Image**: Builds a compressed UDIF HFS+ image with `.DS_Store`, Finder layout, background art, and streaming DMG verifier.

#### Option 2: Native Packaging, Signing & Notarization (Requires macOS)
Use `build/macos/electron-builder.json` and `build/macos/entitlements.mac.plist` on a **macOS host**:
- Targets: `dmg`, `pkg`, `zip`
- Architectures: `universal`, `arm64` (Apple Silicon), `x64` (Intel)
- Hardened Runtime enabled
- Set `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_TEAM_ID`, and `APPLE_APP_SPECIFIC_PASSWORD` via environment variables for signing and `notarytool` notarization.

---

## Linux Build Guide

#### Option 1: Built-in Browser Packager (Ready Now)
- **`.tar.gz`**: Generates portable Linux app bundle with launcher script, `.desktop` entry, icon, and README.

#### Option 2: Native Distribution Packages
Use `build/linux/electron-builder.json` on a Linux host or CI container:
- `AppImage` (`x64`, `arm64`)
- `deb` (`x64`, `arm64`)
- `rpm` (`x64`, `arm64`)
- `flatpak` (`x64`)
- `snap` (`x64`)

Set `APP_MAINTAINER` via environment variable before building.

---

## iOS Build Guide

> **Important Platform Requirement:** Final iOS `.ipa` compilation, device signing, provisioning, and App Store distribution **require a macOS machine with Xcode and an Apple Developer Program account**. These steps cannot be completed on Windows or Linux.

#### What Works on Any OS (Including Windows)
- **iOS Web App `.zip`**: Home-screen web app bundle with Apple touch icons & manifest.
- **Xcode Kit `.zip`**: Generated iOS wrapper project ready to open in Xcode on a Mac.
- **Capacitor iOS Config**: `build/ios/capacitor.config.json` (or via Universal Panel `mode=config`).

#### Finalizing on macOS
1. Open the exported Xcode project (or Capacitor `ios/` workspace) on macOS.
2. Configure your Bundle Identifier (must not be `com.example.*`).
3. Configure signing team & provisioning profile in Xcode (or CI secrets — never commit certificates).
4. Test on Simulator and a physical device.
5. Archive & upload via Xcode Organizer or Transporter.

---

## Security Policy & Architecture

#### Built-in Protections
- **Content Security Policy**: `object-src 'none'; base-uri 'none'; form-action 'none'` in `index.html`.
- **Clickjack Protection**: Early frame-busting/inert guard preserved in `src/core/bootstrap/early-head.js`.
- **Zero Hardcoded Credentials**: `ConfigurationManager` strips secret-like keys (`password`, `secret`, `token`, `privateKey`, `apiKey`) before persistence; all `build/*` configs use `${ENV_VAR}` placeholders; `.gitignore` blocks `.jks`, `.keystore`, `.p12`, `.pfx`, `.pem`, `.mobileprovision`, `.env`.
- **Path Traversal Defense**: `src/utils/path-safety.js` rejects `..`, drive letters, leading slashes, NUL bytes, Windows reserved names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`9`, `LPT1`–`9`), and case collisions. `scripts/serve.js` rejects traversal with HTTP `403`.
- **Optional External Compiler Integrity**: TypeScript compiler download is SHA-256 hash-verified before execution (`checkHash` / `isOfficialTs`).
- **Automated Project Security Scanner**: `src/services/validation-service/project-analyzer.js` scans imported projects for hardcoded API keys/tokens, `eval()`, `javascript:` URLs, `document.write()`, cleartext `http://` URLs, and unsafe paths without executing untrusted project code.
- **Safe Process Execution**: `scripts/environment-check.js` uses `execFileSync` with static argument arrays (no shell interpolation).
- **Secret Redaction**: `src/services/signing-service/signing-service.js` masks credential values in logs.

---

## Troubleshooting

- **Browser shows blank page when opening `index.html` via `file://`**: ES modules (`<script type="module">`) require HTTP. Run `node scripts/serve.js` and open `http://127.0.0.1:4173/`.
- **"No output artifacts" build error**: The Universal Build Engine strictly refuses to report success if an adapter produces empty or missing output. Check the Build Log tab for the real underlying error.
- **iOS/macOS signing fails on Windows**: Final iOS IPA builds, Apple code signing, and notarization require macOS with Xcode and Apple Developer credentials.
- **Android SDK / Gradle not found**: Run `node scripts/environment-check.js`. Even without SDK/Gradle, the built-in browser `ApkCore` engine can produce signed APKs and `.aab` files offline.
- **Service Worker does not register in Web/PWA export**: Service Workers require `https://` or `http://localhost` / `http://127.0.0.1`.
- **Lost signing key warning**: Keep password-protected backups of your key JSON exported from the Signing Key section. Google Play rejects app updates signed with a different key.

---

## Release Checklist

- [ ] `node scripts/validate-project.js` passes with zero errors
- [ ] `npm test` passes (unit, integration, e2e, platform)
- [ ] `node scripts/environment-check.js` output reviewed for target platform
- [ ] Original `html-to-apk-ui-bold.html` and `backups/html-to-apk-ui-bold.original.html` SHA-256 match
- [ ] Project `appId` is NOT `com.example.*`
- [ ] `versionName` and `versionCode` incremented
- [ ] Icons generated (512×512 Play, 1024×1024 macOS/iOS, multi-size `.ico`/MSIX)
- [ ] No hardcoded secrets (`npm run test:integration` confirms)
- [ ] Signed via environment variables / secure CI secrets
- [ ] Artifact verified (SHA-256 checksum recorded in `SHA256SUMS.txt`)
- [ ] Privacy policy generated and hosted (required for Play Store, App Store, Microsoft Store)
- [ ] Manual smoke test on target device/OS (Android, Windows, macOS, Linux, iOS Simulator/Device, Web HTTPS)

---

## Known Limitations

1. **iOS IPA & macOS Signing / Notarization**: Unavailable on Windows/Linux hosts. Requires a macOS machine with Xcode and Apple Developer credentials.
2. **Native Android Gradle/SDK Builds**: `ANDROID_HOME`, `gradle`, `sdkmanager`, `build-tools`, and `ndk` are not installed on the current host. The built-in pure-JS `ApkCore` engine works offline for signed APKs and `.aab` files.
3. **Native Windows Installers & Authenticode Signing**: `electron-builder`, `makensis`, `wix`, `makeappx`, `signtool`, and VS Build Tools are not installed on the current host.
4. **Native Linux Packaging**: Requires a Linux host or Docker container for AppImage, DEB, RPM, Flatpak, and Snap packages.
5. **Headless Browser E2E**: Playwright is not installed locally; legacy interactive browser workflows are verified for DOM ID parity, syntax, and HTTP 200 serving, and marked `PENDING`/`NOT TESTED` rather than falsely passed.
6. **Legacy Monolithic Controller**: `src/features/legacy-app/app-controller.js` (861 KB) remains safely encapsulated in its original IIFE to guarantee zero regressions until Playwright E2E gates exist for incremental decomposition.
7. **Installation & Runtime Verification**: The Universal Build Engine explicitly leaves `installationTested`, `runtimeTested`, and `releaseReady` as `false` until real device/installer verification is executed.

---

## Test Report

Verification performed using Node.js `v26.5.0` built-in test runner (`npm test`) on `win32 (x64)`.

#### Test Suites
- `tests/unit/` — Core subsystems, `ApkCore` cryptographic APK (v2) & AAB (JAR v1) build/verify, path safety, analyzer, 10-state `BUILD_STATES`, `ArtifactStore`, CycloneDX 1.5 SBOM, AI diagnostic guard
- `tests/integration/` — SHA-256 backup parity, 422/422 DOM ID parity, `validateProject()`, zero hardcoded secrets in `build/`
- `tests/regression/` — `feature-inventory.json` sync, audit doc presence, `StateStore` undo/redo, `Logger` redaction, `process-guard`, `update-checker`, templates
- `tests/security/` — `FeatureRegistry`, framework detection, 7-stage lifecycle honesty, environment diagnostics enum, traversal/NUL/reserved/shell injection blocks
- `tests/e2e/` — Local static server HTTP 200 serving of `index.html` + every linked asset, MIME headers, `nosniff`, HTTP `403` path traversal defense
- `tests/platform/` — All 6 adapters, real Web/PWA ZIP export verification, native config JSON validity, honest non-macOS reporting

#### Status Categories
- **IMPLEMENTED & TESTED**: Core modules, `FeatureRegistry`, `ProjectAnalyzer`, `ArtifactStore`, CycloneDX SBOM, AI diagnostic guard, `Web/PWA` exporter, `serve.js`, `environment-check.js`, `validate-project.js`
- **BUILT & ARTIFACT VERIFIED**: Web/PWA `.zip`, signed Android APK (v2) & AAB (JAR v1) in Node test harness
- **BLOCKED / NOT TESTED**: Native Gradle, NSIS/WiX/MakeAppx, macOS signing/notarization, iOS Xcode/IPA, Playwright browser UI click-through, physical device installation & runtime smoke tests

---

## Implementation Tracker — Universal App Builder v2.0

| ID | Milestone | State | Verification |
| --- | --- | --- | --- |
| `M01` | Original backup (`SHA-256` match) | IMPLEMENTED & VERIFIED | `tests/integration/parity.test.js` |
| `M02` | Phase 1–2 Audit & `feature-inventory.json` | IMPLEMENTED & VERIFIED | `tests/regression/regression.test.js` |
| `M03` | Competitive `FEATURE_GAP_ANALYSIS.md` | IMPLEMENTED | Reviewed |
| `M04` | Modular extraction (422/422 DOM IDs, 56 CSS, 235 JS) | IMPLEMENTED & VERIFIED | `validate-project.js` + `parity.test.js` |
| `M05` | New zero-letter brand logo (`app-icon.jpg`, `favicon.svg`, `logo-lockup.svg`) | IMPLEMENTED & VERIFIED | Valid XML + HTTP 200 |
| `M06` | App header renamed to `Universal App Builder` | IMPLEMENTED & VERIFIED | `index.html` + `npm test` |
| `M07` | Core ES modules (`events`, `config`, `state`, `logger`, `errors`, `plugins`, `projects`, `feature-registry`) | IMPLEMENTED & TESTED | `tests/unit/`, `tests/regression/`, `tests/security/` |
| `M08` | 10-State / 7-Stage Universal Build Engine | IMPLEMENTED & TESTED | `tests/unit/v2-upgrades.test.js` |
| `M09` | 6 Platform Adapters + Real Web/PWA Exporter | IMPLEMENTED & TESTED | `tests/platform/adapters.test.js` |
| `M10` | Pure-JS Android APK (v2) & AAB (JAR v1) signing & verification | IMPLEMENTED, BUILT & ARTIFACT VERIFIED | `tests/unit/apk-core.test.js` |
| `M11` | Framework-aware Project Analyzer & Security Scanner | IMPLEMENTED & TESTED | `tests/security/security.test.js` |
| `M12` | Artifact Store, non-overwrite guard & CycloneDX 1.5 SBOM | IMPLEMENTED & TESTED | `tests/unit/v2-upgrades.test.js` |
| `M13` | Opt-in secret-redacted AI Diagnostic Builder | IMPLEMENTED & TESTED | `tests/unit/v2-upgrades.test.js` |
| `M14` | GitHub Actions multi-OS CI workflow | IMPLEMENTED (unexecuted until pushed to GitHub) | `tests/unit/v2-upgrades.test.js` |
| `M15` | Native Android Gradle / Windows NSIS-MSIX / macOS notarization / iOS IPA / Linux DEB-RPM | CONFIG-ONLY / BLOCKED (external tools/OS required) | Honest `environment-check.js` |
| `M16` | Full headless Playwright click-through E2E | NOT TESTED (Playwright not installed) | Pending install |

---

## Changelog

#### 1.0.0-universal (2026-12-24)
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

---

## Feature Gap Analysis — Universal App Builder

Competitive capability comparison against **Android Studio, Visual Studio, VS Code, IntelliJ IDEA, Xcode, Electron, Tauri, Capacitor, Ionic, Flutter, React Native, PWABuilder, Webpack/Vite**, and modern CI/CD release tools.

#### Priority Scale
- **P0 — Critical**: Security, data loss, broken core functionality, dishonest build status.
- **P1 — High**: Essential universal app-builder capabilities.
- **P2 — Medium**: Important productivity and professional IDE features.
- **P3 — Low**: Optional enhancements and advanced integrations.

#### Gap Inventory (5 Gap Categories)

| ID | Feature / Capability | Category | Gap Type | Priority | Existing Status | Expected Professional Behavior | Implementation / Action | Testing Strategy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `G01` | Runtime Feature Registry | Architecture | Missing | **P1** | Static JSON only | App dynamically discovers and reports live status of every capability | Implement `src/core/feature-registry.js` + wire into `application.js` & UI panel | Unit test + UI tab |
| `G02` | Framework Detection (Vite, React, Vue, Angular, Capacitor, Electron, Tauri) | Project Intelligence | Incomplete | **P1** | Only detects single-file HTML vs multi-file web | Inspect `package.json`, config files, deps, scripts, routing mode, `.env` refs | Upgrade `src/services/validation-service/project-analyzer.js` | Unit tests with synthetic project manifests |
| `G03` | 7-Stage Build Lifecycle Separation | Build Engine | Weak | **P0** | Single `status` (`success`/`failed`) | Separate `buildStarted`, `compilationCompleted`, `packagingCompleted`, `artifactVerified`, `installationTested`, `runtimeTested`, `releaseReady` + toolchain snapshot | Upgrade `src/core/build-engine.js` | Unit tests verifying honest `false` defaults for untested install/runtime stages |
| `G04` | Rich Environment Diagnostics (`READY`/`MISSING`/`OUTDATED`/`MISCONFIGURED`/`UNSUPPORTED`) + Fix Guides | Environment | Weak | **P1** | Boolean `OK`/`MISS` only; misses `pnpm`, `yarn`, `git`, NDK, Build Tools, VS Build Tools | Structured status enum, version checks, exact install commands, env var setup, validation commands | Upgrade `scripts/environment-check.js` | Unit test verifying statuses & guidance fields |
| `G05` | Template Manager UI Integration | IDE / UX | Incomplete | **P2** | `templates.js` existed as API only (not clickable in UI) | Users can browse & preview/export starter templates directly inside Universal Panel | Wire `templates.js` into `universal-panel.js` | Unit + DOM verification |
| `G06` | Dedicated Security Test Suite (`tests/security/`) | QA / Security | Missing | **P1** | Security checks mixed into unit/integration tests | Dedicated test suite covering traversal, XSS sinks, secret stripping, process allowlist, ZIP bombs/collisions | Create `tests/security/security.test.js` | `npm run test:security` |
| `G07` | Full Headless Browser E2E Suite (Playwright) | QA | Missing (Tool Unavailable) | **P1** | Playwright not installed on host | Automated click-through of all 146 buttons, 5 dialogs, icon editor, preview, APK download | Document prerequisite; keep embedded `selfTest` (`#testBtn`) + `04-mcp-and-agent-kit.js` intact | Run once Playwright is installed |
| `G08` | Decompose `app-controller.js` (861 KB) into independent ES modules | Architecture | Weak | **P2** | Single preserved IIFE inside `src/features/legacy-app/app-controller.js` | Separate Windows PE/MSIX, macOS DMG, Linux TAR, Store assets, Preview, Linter | Incremental slices behind Playwright regression gate (see `MIGRATION_ROADMAP.md`) | Regression parity per slice |
| `G09` | Lazy-load Binary Blobs (`EXE_STUB_B64`, Python MCP server) | Performance | Weak | **P2** | Inlined as base64 strings (~1 MB parsed on boot) | Move to `public/assets/` fetched on demand | Planned Phase 6 after `app-controller.js` split | Bundle size + boot timing benchmark |
| `G10` | Off-main-thread Web Workers (Image Compress, Analysis) | Performance | Missing | **P3** | Runs synchronously / chunked on main thread | Move heavy scans & PNG/WebP transforms into `src/workers/` | Optional future upgrade | Large multi-thousand-file benchmark |
| `G11` | Native Android Gradle / Kotlin / NDK Build Execution | Android | Unavailable on Host | **P1** | Built-in zero-SDK `ApkCore` works; `ANDROID_HOME` & `gradle` not installed | Native Gradle AAB/APK builds + ABI splits + Build Tools/NDK validation | Config template ready (`build/android/capacitor.config.json`); host needs Android SDK + Gradle | Run in CI/configured Android machine |
| `G12` | Native Windows NSIS / WiX / MSIX Signing | Windows | Unavailable on Host | **P1** | Built-in `.exe` stub & `.msix` packager work; native tools absent | Signed EXE/MSI/MSIX, file associations, deep links, auto-update | Config template ready (`build/windows/electron-builder.json`); host needs tools + Authenticode cert | Run in Windows CI |
| `G13` | Native macOS Signing, Notarization, Stapling & PKG | macOS | Unavailable on Windows | **P1** | Built-in `.app.zip` & UDIF `.dmg` work | Signed/notarized universal DMG/PKG/APP | Config & entitlements ready (`build/macos/`); **requires macOS + Apple Developer ID** | Run on macOS CI runner |
| `G14` | Native iOS Xcode Build, Simulator, Device & IPA Signing | iOS | Unavailable on Windows | **P1** | Web App `.zip`, Xcode Kit `.zip`, Capacitor config work | Signed IPA, provisioning profiles, TestFlight/App Store | Config ready (`build/ios/`); **requires macOS + Xcode + Apple Developer account** | Run on macOS CI runner |
| `G15` | Native Linux AppImage / DEB / RPM / Flatpak / Snap | Linux | Unavailable on Windows | **P2** | Built-in `.tar.gz` + `.desktop` launcher works | Native packages with dependency metadata | Config ready (`build/linux/electron-builder.json`); run on Linux/Docker | Run on Ubuntu CI runner |
| `G16` | Full IDE Code Editor (Syntax Highlighting, Linting, IntelliSense) | IDE | Weak | **P2** | Plain textarea modal (`#fedit`) | Monaco / CodeMirror-class editor with tabs, search/replace, live split preview | Integrate optional lightweight editor while keeping `#fedit` fallback | UI E2E |
| `G17` | In-App Git Integration / Visual Diff | IDE | Missing | **P3** | Not present | Status, commit, branch, diff inside builder | Excluded from browser core; handled via external VS Code/Git CLI | N/A (excluded) |
| `G18` | Native Mobile Device Emulator | Testing | Excluded (Use Android Studio / Xcode) | **P3** | Device-sized iframe preview (`#pvBox`) exists | Full OS kernel virtualization | Intentionally excluded (use Android Studio Emulator / iOS Simulator via `adb`) | N/A |

#### Summary: What Should Be Built vs Integrated vs Excluded
- **Implemented Now (Native in this repo)**: `G01` Feature Registry, `G02` Framework & Project Intelligence, `G03` 7-Stage Build Lifecycle, `G04` Rich Environment Manager, `G05` Template UI integration, `G06` Dedicated Security Test Suite.
- **Integrated via External Toolchains (Config templates & honest checks provided)**: `G11`–`G15` (Capacitor/Gradle, Electron Builder, NSIS/WiX/MakeAppx, Xcode, Flatpak/Snap).
- **Intentionally Deferred/Excluded**: `G17` Git GUI (use external Git), `G18` OS-level Emulator (use Android Studio/Xcode).

---

## Feature Migration Matrix

Status legend:
- **PASS** — Migrated and verified by automated Node.js tests (`npm test`).
- **PENDING** — Migrated intact (DOM IDs, syntax, HTTP 200 verified), pending interactive headless browser/Playwright E2E run (Playwright is not installed in this environment).
- **UNAVAILABLE** — Requires external OS/toolchain unavailable on this Windows host (e.g., macOS/Xcode for iOS IPA signing).

| Feature | Original | Migrated | Tested | Status |
| --- | --- | --- | --- | --- |
| Original file backup (`SHA-256` match) | Yes | Yes (`backups/`) | Yes | PASS |
| All 422 unique DOM IDs preserved | Yes | Yes (`index.html`) | Yes | PASS |
| Static HTTP serving & security headers | N/A (new) | Yes (`scripts/serve.js`) | Yes | PASS |
| Header, Theme Switcher & Navigation | Yes | Yes (`src/styles/`, `src/core/bootstrap/`) | No (DOM/syntax only) | PENDING |
| Promo / Onboarding Panel | Yes | Yes (`index.html`, `app-controller.js`) | No | PENDING |
| File Import & Project Explorer | Yes | Yes (`app-controller.js`) | No | PENDING |
| Built-in File Editor Modal (`fedit`) | Yes | Yes (`index.html`, `app-controller.js`) | No | PENDING |
| Secret & Dev-File Scanners + Size Report | Yes | Yes (`app-controller.js` + `project-analyzer.js`) | Yes (`project-analyzer.js`) | PASS |
| Image Optimization (Shrink & WebP) | Yes | Yes (`app-controller.js`) | No | PENDING |
| Paste Code & Markdown Converter | Yes | Yes (`app-controller.js`) | No | PENDING |
| TypeScript / JSX Compiler Integration | Yes | Yes (`app-controller.js`, `compiler-service.js`) | No | PENDING |
| Multi-Project Management & Backups | Yes | Yes (`app-controller.js` + `project-manager.js`) | Yes (`project-manager.js`) | PASS |
| App Details & Package ID Helpers | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| Screen, Orientation, Bars & Colors | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| Quick Presets & Option Sets | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| Device Permissions & Page Behaviour | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| Icon Editor & Generator | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| Signing Key Manager | Yes | Yes (`app-controller.js` + `signing-service.js`) | Yes (`redactSecrets` / `ApkCore.generateKey`) | PASS |
| Pure-JS Android APK Engine (Signed v2) | Yes | Yes (`src/platforms/android/apk-core.js` + `dex-payload.js`) | Yes (`buildApk` + `verifyApk`) | PASS |
| Pure-JS Android `.aab` Engine (JAR v1) | Yes | Yes (`src/platforms/android/apk-core.js`) | Yes (`buildAab` + `verifyJar`) | PASS |
| Android Capacitor/Gradle Config Template | N/A (new) | Yes (`build/android/`, `android/adapter.js`) | Yes | PASS |
| Native Android Gradle/SDK Build | N/A | Config ready | No | UNAVAILABLE |
| Windows `.exe` Packer & Bundle | Yes | Yes (`app-controller.js`) | No (browser UI) | PENDING |
| Microsoft Store `.msix` Packager | Yes | Yes (`app-controller.js`) | No (browser UI) | PENDING |
| Windows Electron Builder Config (NSIS/MSI/Portable/MSIX) | N/A (new) | Yes (`build/windows/`, `windows/adapter.js`) | Yes | PASS |
| Native Windows NSIS/WiX/MakeAppx Signing | N/A | Config ready | No | UNAVAILABLE |
| Linux `.tar.gz` App Builder | Yes | Yes (`app-controller.js`) | No (browser UI) | PENDING |
| Linux Electron Builder Config (AppImage/DEB/RPM/Flatpak/Snap) | N/A (new) | Yes (`build/linux/`, `linux/adapter.js`) | Yes | PASS |
| macOS `.app.zip` & `.dmg` Builder + Verifier | Yes | Yes (`app-controller.js`) | No (browser UI) | PENDING |
| macOS Electron Builder Config & Entitlements | N/A (new) | Yes (`build/macos/`, `macos/adapter.js`) | Yes | PASS |
| macOS Code Signing & Notarization | N/A | Config ready | No | UNAVAILABLE |
| iOS Web App `.zip` & Xcode Kit `.zip` | Yes | Yes (`app-controller.js`, `ios/adapter.js`) | No (browser UI) | PENDING |
| iOS Capacitor Config | N/A (new) | Yes (`build/ios/`, `ios/adapter.js`) | Yes | PASS |
| iOS IPA / Xcode Device Build & App Store Signing | N/A | Config ready | No | UNAVAILABLE |
| Web / PWA Export (HTML, Manifest, SW, ZIP) | N/A (new) | Yes (`src/platforms/web/`) | Yes (ZIP verified) | PASS |
| Store Assets, Graphics & Preview | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| Live Device Preview | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| File Checker, Linter & Auto-Fix | Yes | Yes (`app-controller.js`, `enhancements/`) | No | PENDING |
| Build Console, Progress, Cancel, Retry & History | Yes | Yes (`app-controller.js` + `build-engine.js`) | Yes (`UniversalBuildEngine`) | PASS |
| Finished APK Modal (`doneDlg`) & Guide (`guideDlg`) | Yes | Yes (`index.html`, `app-controller.js`) | No | PENDING |
| Embedded Browser Self-Test Suite | Yes | Yes (`app-controller.js`, `05-studio-and-self-test.js`) | No (needs browser) | PENDING |
| Embedded MCP Server & Playwright Agent Kit | Yes | Yes (`04-mcp-and-agent-kit.js`, `05-studio-and-self-test.js`) | No (syntax only) | PENDING |
| 200+ Incremental Enhancement Layers | Yes | Yes (`src/features/enhancements/01..06`) | No (DOM/syntax/HTTP only) | PENDING |
| Universal Build Engine (Queue/Cancel/Retry/History/Verify) | N/A (new) | Yes (`src/core/build-engine.js`) | Yes | PASS |
| Automatic Project Analyzer | N/A (new) | Yes (`src/services/validation-service/project-analyzer.js`) | Yes | PASS |
| Path Traversal & Archive Entry Validator | N/A (new) | Yes (`src/utils/path-safety.js`) | Yes | PASS |
| No Hardcoded Credentials Guard | N/A (new) | Yes (`configuration.js`, `build/*`, `.gitignore`) | Yes | PASS |

---

## Project Audit — HTML to APK (`html-to-apk-ui-bold.html`)

#### Executive Summary

- **Source File**: `html-to-apk-ui-bold.html`
- **File Size**: `1,785,292` bytes (`1,784,654` chars, `14,834` lines)
- **SHA-256 (original & backup)**: `CA93B0E162FC1352C12DE2D0351C00BF1686062F48F7C061B2189163DAFFFD0D`
- **Backup Location**: `backups/html-to-apk-ui-bold.original.html`
- **Declared Runtime Version**: `window.H2A_VERSION = '0.0.1'` (with cumulative changelog headers spanning v0.0.1–v6.x+ and round 1–4 interface passes)
- **Runtime Architecture**: Zero-external-dependency, pure client-side HTML/CSS/JS application running directly in modern browsers using Web Crypto API, CompressionStream, Canvas, IndexedDB, localStorage, and File/Blob APIs.

#### Quantitative Codebase Breakdown

| Metric | Count | Notes |
| --- | ---: | --- |
| Total lines | 14,834 | L1–L1326 changelog comments, L1327–L14834 HTML/CSS/JS |
| `<style>` blocks | 56 | 1,321 lines total (base L1346–L2238 + 55 layered patch/polish blocks) |
| `<script>` blocks | 235 | 11,694 lines total (early L1335–L2955, ApkCore L2956–L3893, Main App L3894–L11727, Enhancements L11728–L14805) |
| Unique DOM `id`s | 422 | 0 duplicate IDs in body markup |
| `<button>` elements | 146 | Core build, store, editing, preview, key, export, and settings actions |
| `<input>`/`<select>`/`<textarea>` | 126 | App metadata, colors, permissions, page behavior, store fields, pasted code |
| `<dialog>` modals | 5 | `fedit`, `doneDlg`, `guideDlg`, `spDlg`, `pwDlg` |
| `window.*` exports | 67 | Including `h2a`, `H2A_VERSION`, `h2aTick`, `h2aAabInfo`, `h2aMsixInfo`, `h2aSave`, `h2aSaveAll`, `h2aSetListing`, etc. |
| `localStorage` keys | 30 | Prefixed with `h2a-*` (plus `h2aSP`, `h2a_`) |
| `IndexedDB` databases | 2 | `h2a-files` (project files), `h2a-compiler` (optional cached TS compiler) |

#### Embedded Binary / Tool Payloads

| Payload | Location | Purpose |
| --- | --- | --- |
| `DEX_B64` | L3495–L3892 | Precompiled Android Dalvik bytecode (`classes.dex`) enabling zero-SDK browser-side APK/AAB builds |
| Windows Stub `.exe` | L6100–L6363 | Prebuilt Windows executable stub injected with PE `.rsrc` icons, version info, manifest, checksum, and packed web files |
| Embedded MCP Server | L13403 (~77 KB base64) | Stdio Python MCP server allowing AI coding agents to drive HTML-to-APK |
| Playwright Agent Kit | L13536 (~33 KB) & L14007 (~6 KB) | `server.mjs` Playwright automation script and `PROMPTS.md` kit |

#### Key Structural Observations

1. **Zero Duplicate DOM IDs**: All 422 static HTML element IDs are unique.
2. **High Functional Maturity**: Already includes genuine binary format generators (AXML, protobuf XML, `resources.arsc`, ZIP, DER/X.509, APK Signature Scheme v2, JAR v1 signing, PE/EXE resources, MSIX, ICNS, TAR/GZIP, HFS+/UDIF `.dmg`, `.DS_Store`, `bplist`, Apple alias records).
3. **Organic Patch Layering**: Lines 11728–14832 contain ~200 incremental `<script>` and `<style>` blocks layered on top of the core engine. Refactoring must extract and load these deterministically without losing a single listener, button, or CSS rule.
4. **Cross-Platform Expansion Opportunity**: While browser-side packagers exist for Android APK/AAB, Windows `.exe`/`.msix`, macOS `.app.zip`/`.dmg`, Linux `.tar.gz`, and iOS web app/Xcode kit, adding a **Universal Build Engine** (queue, progress, cancel, retry, history, parallel safe execution), **Web/PWA export**, **CLI environment checks**, **native framework config generators** (Capacitor, Electron Builder, Flatpak/Snap), **automatic project analyzer**, and **automated tests** elevates it into a true production-grade Universal Cross-Platform App Builder.

#### Host Environment Snapshot (Audit Time)

- **OS**: Windows (PowerShell `pwsh`)
- **Node.js**: `v26.5.0` (built-in `node:test` available)
- **npm**: `11.17.0`
- **Python**: `3.14.6`
- **Java**: `openjdk 1.8.0_345` on PATH + `JAVA_HOME=C:\tools\jdk-21.0.13+9` (`keytool.exe`, `jarsigner.exe`)
- **Android Platform Tools**: `C:\tools\platform-tools\adb.exe`
- **ANDROID_HOME / ANDROID_SDK_ROOT**: Not set
- **Gradle / sdkmanager**: Not found on PATH
- **Windows native packagers (`makensis`, `wix`, `candle`, `makeappx`, `signtool`)**: Not found on PATH
- **Additional toolchains**: `dotnet`, `cargo`, `rustc` present
- **Git**: Workspace is not yet a git repository

---

## Existing Features Inventory

Every feature below was identified directly in `html-to-apk-ui-bold.html` and MUST be preserved at 100% parity during modularization.

| # | Feature | Original Location | Key Dependencies / APIs | Current Functionality | Test Status | Migration Destination | Improvement Opportunities |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | Header, Theme Switcher & Navigation | L1345, L2278–L2288, L3909 | `localStorage(h2a-theme)`, `matchMedia` | Dark/light theme toggle, Guide, MCP server, Features, PWA Install buttons | Baseline (manual/static) | `src/components/header/` + `src/styles/base.css` | Unified command bar & keyboard shortcuts |
| 2 | Promo / Onboarding Panel | L2290–L2306, L2748–L2749, L8240 | `localStorage(h2a-promo)` | Feature showcase, Start with example, Hide toggle | Baseline | `src/components/dashboard/` | Project templates gallery |
| 3 | File Import & Project Explorer | L2307–L2331, L3914–L4357 | File API, Drag & Drop, `readZip`, `IndexedDB(h2a-files)` | Single HTML, multi-file folder, ZIP import, strip common root, best entry detection, `+ New file`, delete with undo, persistence | Baseline | `src/features/project-management/` | Rich tree view, search, context menu |
| 4 | Built-in File Editor Modal (`fedit`) | L2332–L2337, L4152–L4239 | `<dialog>`, DOM | Edit text/HTML/CSS/JS files inline and save back to project | Baseline | `src/features/html-editor/` | Syntax highlighting, split live preview |
| 5 | Secret & Dev-File Scanners + Size Report | L2338–L2342, L4027–L4087 | Regex, File metadata | Detect leaked API keys/secrets, detect `node_modules`/dev files, size report, one-click exclusion | Baseline | `src/services/validation-service/` | Unified security & asset audit report |
| 6 | Image Optimization (Shrink & WebP) | L2341, L10019–L10184, L10699 | Canvas `toBlob`, regex URL rewrite | Shrink large PNG/JPG in place, convert PNG/JPG to WebP and rewrite references | Baseline | `src/features/asset-manager/` | Batch preview & before/after metrics |
| 7 | Paste Code & Markdown Converter | L2347–L2351, L9406–L9557 | Pure JS parser | Auto-detect language (HTML/CSS/JS/MD), convert Markdown to HTML, paste as `index.html`, line/char counter, undo | Baseline | `src/features/html-editor/` | Live Markdown split preview |
| 8 | TypeScript / JSX Compiler Integration | L2352–L2360, L9558–L9670 | `IndexedDB(h2a-compiler)`, SHA-256 verification | Optional pinned TypeScript compiler download with hash verification, transpile TS/JSX, forget compiler | Baseline | `src/services/compiler-service/` | Offline bundled transpile option |
| 9 | Multi-Project Management & Backups | L2361–L2364, L4938–L5188, L14314–L14328 | `localStorage(h2a-projects)`, `makeZip` | New app, Copy app, Remove, Full backup `.zip`, JSON Backup/Restore, Peek backup contents, damaged-data guard | Baseline | `src/features/project-management/` | Git-friendly folder export |
| 10 | App Details & Package ID Helpers | L2365–L2378, L4358–L4432, L4741–L4762 | DOM, validation | App name, length counter, Shorten to 30, Package ID generator, custom prefix, copy ID, version name/code validation & bump | Baseline | `src/features/settings/` | Shared schema validation across platforms |
| 11 | Screen, Orientation, Bars & Colors | L2379–L2403, L4753–L4881 | Canvas, CSS hex/rgb/hsl parser | Orientation selector, splash background color, match icon, status/nav bar colors, page color match | Baseline | `src/features/settings/` | Adaptive theme preview |
| 12 | Quick Presets & Option Sets | L2404–L2416, L4882–L4937, L10558–L10639 | `localStorage(h2a-optsets)` | Quick presets, Suggest preset from code, All off + Undo, Save/Use my preset, Export/Import options file | Baseline | `src/features/settings/` | Shareable JSON preset profiles |
| 13 | Device Permissions & Page Behaviour | L2417–L2464, L4977–L5016, L13550 | Static code scan | 15+ switches (fullscreen, internet, cleartext, camera, mic, geo, vibrate, etc.), hardware auto-detect, Match switches, all off + undo | Baseline | `src/features/settings/` | Permission-to-manifest diff viewer |
| 14 | Icon Editor & Generator | L2465–L2485, L4522–L4740, L14119–L14149 | Canvas 2D | Auto icon, upload custom, extract from page, background fill, round corners, turn/flip/grayscale/margin/crop, Undo/Redo, export 512px PNG & all sizes `.zip` | Baseline | `src/features/asset-manager/` | Adaptive icon layer live mask preview |
| 15 | Signing Key Manager | L2486–L2511, L5189–L5427 | Web Crypto RSA/SHA-256, DER/X.509 | Generate/persist signing key, password-protected JSON export/import, SHA-256/SHA-1 fingerprint copy, `.pem` export, key rotation + restore previous | Baseline | `src/features/signing-manager/` | Environment variable secret guard |
| 16 | Pure-JS Android APK Engine | L2956–L3893, L7527–L8095 | `DEX_B64`, `ApkCore`, Web Crypto | Builds real installable signed APK (AXML, `resources.arsc`, adaptive icon XML, ZIP, X.509, APK Signature Scheme v2, verifier) | Baseline | `src/platforms/android/apk-core.js` | Add Capacitor/Gradle project generator |
| 17 | Android App Bundle (`.aab`) & Play Kit | L3116–L3147, L3389–L3468, L7278–L7526, L8096–L8239 | `ApkCore`, JAR v1 signer | Builds protobuf `.aab` with JAR v1 signing + verifier, Play Store project `.zip`, Check Play project, bundletool commands | Baseline | `src/platforms/android/` | Integrate Gradle/bundletool CLI detection |
| 18 | Windows `.exe` Packer & Bundle | L6100–L6617 | `EXE_STUB_B64`, PE `.rsrc` writer | Injects icon, version info, manifest, checksum into stub `.exe`; file:// link fixer; README; Unblock `.cmd`; `.zip` bundle | Baseline | `src/platforms/windows/` | Add Electron Builder EXE/MSI/Portable configs |
| 19 | Microsoft Store `.msix` Packager | L7197–L7277, L13234–L13252 | `makeZip`, SHA-256 | Generates MSIX package manifest, blockmap, content types, icons, family name, Partner Center helper | Baseline | `src/platforms/windows/msix.js` | Add `makeappx`/`signtool` CLI bridge |
| 20 | Linux Desktop App (`.tar.gz`) | L6618–L6809 | TAR ustar, `CompressionStream` gzip | Builds Linux `.tar.gz` with launcher script, `.desktop` entry, icon, README | Baseline | `src/platforms/linux/` | Add AppImage/DEB/RPM/Flatpak/Snap configs |
| 21 | macOS `.app.zip` & `.dmg` Builder | L6618–L7196 | ICNS, `bplist`, `macAlias`, `.DS_Store`, HFS+/UDIF | Builds `.app` in `.zip`, compressed UDIF `.dmg` with Finder layout & background, streaming DMG verifier | Baseline | `src/platforms/macos/` | Add Electron Builder DMG/PKG/Notarization configs |
| 22 | iOS Web App & Xcode Kit | L5475–L5819 | `makeZip`, manifest/apple-touch-icon | Builds iOS web app `.zip` and Xcode wrapper project `.zip` + platform compatibility check | Baseline | `src/platforms/ios/` | Add Capacitor iOS config & explicit macOS notice |
| 23 | Store Assets, Graphics & Preview | L5820–L6099, L13781–L13999 | Canvas, `spDlg` modal | Opaque RGB icons, 1024×500 feature graphic, 720×1080 poster, screenshot resizer/checker/capture, Store text writer, mock Play/App/MS Store preview | Baseline | `src/features/store-assets/` | Export JSON + multi-locale store listings |
| 24 | Live Device Preview | L2575–L2581, L10185–L10450, L14466 | Sandboxed `iframe`, Blob URLs | In-memory asset rewriting, true device sizes, rotate, fullscreen, offline test, page picker, runtime error capture & copy | Baseline | `src/features/device-preview/` | Multiple side-by-side device frames |
| 25 | File Checker, Linter & Auto-Fix | L10739–L11520, L9796–L10018, L14266 | Regex, JS syntax check | HTML/CSS/JS lint, missing file/ad/API detection, safe filename rename, case fix, placeholder generation, copy problems | Baseline | `src/services/validation-service/` | Unified analyzer dashboard |
| 26 | Build Console, Progress, Cancel, Retry & History | L2582–L2595, L4476–L4517, L9754–L9795, L13021 | `localStorage(h2a-history)` | Real-time build log (copy/save/clear), progress bar, cancel/retry, session download history, SHA-256 checksum list | Baseline | `src/features/build-manager/` | Unified multi-platform build queue |
| 27 | Finished APK Modal (`doneDlg`) & Report | L2751–L2782, L11602–L11693 | `<dialog>`, Blob | Download, Share, Copy build summary, Save build report `.json`, SDK code tabs, key backup reminder | Baseline | `src/components/modals/` | Multi-platform artifact summary modal |
| 28 | Built-in Guide, Privacy Policy & Checklists (`guideDlg`) | L2783–L2937, L6057, L11479 | `<dialog>` | Multi-tab publishing guide, auto privacy policy generator (.txt/.html), security notes, store checklists, FAQ | Baseline | `src/components/modals/` | Searchable integrated docs pane |
| 29 | Embedded Self-Test Suite | L8240–L9405, L13732–L13762, L14450 | Browser JS test harness | Runs automated `T(...)` checks across engines & outputs without downloading; Copy self-test result | Baseline | `src/features/diagnostics/` | Mirror critical tests in Node `tests/` |
| 30 | Embedded MCP Server & Playwright Agent Kit | L13401–L13549, L14000–L14011 | Base64 Python & JS bundles | Downloadable stdio MCP server for AI agents + `server.mjs` Playwright automation kit + `PROMPTS.md` | Baseline | `src/features/agent-kit/` | Documented CLI/MCP integration |
| 31 | Incremental Enhancement Layers (200+ blocks) | L11728–L14832 | DOM listeners, CSS overrides | Clipboard helpers, accessibility, APK permission reader & comparison, Build picks, Check everything, UI polish & bold theme | Baseline | `src/features/enhancements/` + `src/styles/` | Progressively fold into core feature modules |
| 32 | Web / PWA Export (New) | N/A (new target) | `makeZip`, Web Manifest, SW | Static HTML/CSS/JS bundle + `manifest.webmanifest` + offline `sw.js` + ZIP export | New | `src/platforms/web/` | Full PWA installability & Lighthouse checks |

---

## Detailed Feature Inventory

Machine-readable counterpart: [`feature-inventory.json`](./feature-inventory.json)

Every feature includes Feature ID, UI entry points, functions/modules, dependencies, data stores, events, current behavior, known issues, test coverage, and migration destination.

| ID | Feature | Source Location | UI Entry Points | Key Dependencies | Data Stores | Test Coverage | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `F01` | Header, Theme & Navigation | `early-head.js`, `index.html` | `#guideBtn`, `#mcpBtn`, `#featBtn`, `#installBtn`, `#themeBtn` | `matchMedia` | `localStorage(h2a-theme)` | DOM/HTTP parity | PENDING (E2E browser) |
| `F02` | Promo / Onboarding Panel | `index.html`, `app-controller.js` | `#promo`, `#promoHide`, `#promoStart` | DOM | `localStorage(h2a-promo)` | DOM/HTTP parity | PENDING (E2E browser) |
| `F03` | File Import & Explorer | `app-controller.js` | `#fileList`, `#exampleBtn`, `#feNew`, `#clearBtn`, drop zone | File API, `readZip` | `IndexedDB(h2a-files)` | DOM/HTTP parity | PENDING (E2E browser) |
| `F04` | Built-in File Editor Modal | `index.html`, `app-controller.js` | `#fedit`, `#feClose`, `#feSave` | `<dialog>` | In-memory `files[]` | DOM/HTTP parity | PENDING (E2E browser) |
| `F05` | Secret, Dev-File & Size Analyzer | `app-controller.js`, `project-analyzer.js` | `#secretBar`, `#secretDrop`, `#sizeBox`, `#devDrop`, `#universalBuilderRoot` | Regex, UTF-8 decoder | Read-only | Unit tested (`npm test`) | PASS |
| `F06` | Image Shrink & WebP Converter | `app-controller.js` | `#shrinkBtn`, `#webpBtn` | Canvas `toBlob` | `IndexedDB(h2a-files)` | DOM/HTTP parity | PENDING (E2E browser) |
| `F07` | Paste Code & Markdown Converter | `app-controller.js` | `#pasteBtn`, `#langBox` | Pure-JS MD parser | `localStorage` prefs | DOM/HTTP parity | PENDING (E2E browser) |
| `F08` | TypeScript / JSX Compiler | `app-controller.js`, `compiler-service.js` | `#langNet`, `#langClear` | Web Crypto SHA-256, optional CDN | `IndexedDB(h2a-compiler)` | DOM/HTTP parity | PENDING (E2E browser) |
| `F09` | Multi-Project & Backup Manager | `app-controller.js`, `project-manager.js` | `#projNew`, `#projDup`, `#projDel`, `#projFull`, `#projBackup` | `makeZip`, JSON | `localStorage(h2a-projects)` | Unit tested (`ProjectManager`) | PASS |
| `F10` | App Details & Package ID | `app-controller.js`, `enhancements/01..06` | `#appName`, `#pkg`, `#pkgPrefixBtn`, `#pkgCopy`, `#verBump` | Validation regex | `localStorage` | DOM/HTTP parity | PENDING (E2E browser) |
| `F11` | Screen, Bars & Theme Colors | `app-controller.js` | `#orientBox`, `#barBox`, `#bgFromIcon`, `#barPage`, `#barSame` | Canvas, CSS parser | `localStorage` | DOM/HTTP parity | PENDING (E2E browser) |
| `F12` | Quick Presets & Option Sets | `app-controller.js` | `#presetBox`, `#setBox`, `#setSave`, `#setExport`, `#setImportBtn` | JSON | `localStorage(h2a-optsets)` | DOM/HTTP parity | PENDING (E2E browser) |
| `F13` | Permissions & Page Behaviour | `app-controller.js`, `enhancements/05` | `#optFindBox`, permission checkboxes | Static code scan | `localStorage` | DOM/HTTP parity | PENDING (E2E browser) |
| `F14` | Icon Editor & Export | `app-controller.js`, `enhancements/06` | `#iconDrop`, `#iconPage`, `#iconReset`, `#iconSave`, `#iconAll` | Canvas 2D, `makeZip` | `IndexedDB`/dataURL | DOM/HTTP parity | PENDING (E2E browser) |
| `F15` | Signing Key Manager | `app-controller.js`, `signing-service.js` | `#keyBox`, `#keyExport`, `#keyCopy`, `#keyCopy1`, `#keyPem`, `#keyNew`, `#keyPrev` | Web Crypto RSA/SHA-256 | `localStorage(h2a-key*)` | Unit tested (`generateKey`, `redactSecrets`) | PASS |
| `F16` | Android APK Engine (Signed v2) | `src/platforms/android/apk-core.js`, `dex-payload.js` | `#buildBtn`, `#dockBuild` | `CompressionStream`, Web Crypto | Key + files | Unit tested (`buildApk` + `verifyApk`) | PASS |
| `F17` | Android AAB (JAR v1) & Play Kit | `apk-core.js`, `app-controller.js`, `android/adapter.js` | `#aabBtn`, `#playBtn`, `#playChkBtn` | `CompressionStream`, Web Crypto | Key + files | Unit tested (`buildAab` + `verifyJar`) | PASS |
| `F18` | Windows `.exe` Packer & Bundle | `app-controller.js`, `windows/adapter.js` | `#exeBtn`, `#exeZipBtn`, `#winHelp` | Embedded stub `.exe`, PE writer | Files + icon | Config unit tested; browser pack PENDING | PENDING |
| `F19` | Microsoft Store `.msix` Packager | `app-controller.js`, `windows/adapter.js` | `#msixBtn`, `#msBox` | `makeZip`, SHA-256 | Store identity | Config unit tested; browser pack PENDING | PENDING |
| `F20` | Linux `.tar.gz` App Builder | `app-controller.js`, `linux/adapter.js` | `#linuxBtn` | TAR ustar, gzip | Files + icon | Config unit tested; browser pack PENDING | PENDING |
| `F21` | macOS `.app.zip` & `.dmg` Builder | `app-controller.js`, `macos/adapter.js` | `#macBtn`, `#dmgBtn`, `#dmgQuick` | ICNS, `bplist`, `.DS_Store`, UDIF | Files + icon | Config unit tested; browser pack PENDING | PENDING |
| `F22` | iOS Web App & Xcode Kit | `app-controller.js`, `ios/adapter.js` | `#iosPwa`, `#iosKit` | `makeZip` | Files + icon | Config & honesty check PASS | PASS (config/check) |
| `F23` | Store Assets & Store Preview | `app-controller.js`, `enhancements/05` | `#storeBtn`, `#storePv`, `#allStoreBtn`, `#spDlg` | Canvas, `<dialog>` | `localStorage(h2a-sp-edits)` | DOM/HTTP parity | PENDING (E2E browser) |
| `F24` | Live Device Preview | `app-controller.js`, `enhancements/06` | `#pvBtn`, `#pvBox`, `#pvReload`, `#pvRot`, `#pvFull`, `#pvClose` | Sandboxed `iframe`, Blob URLs | In-memory | DOM/HTTP parity | PENDING (E2E browser) |
| `F25` | File Checker, Linter & Auto-Fix | `app-controller.js`, `enhancements/06` | `#checkBtn`, `#fixBtn`, `#allCheckBtn` | Regex, JS syntax check | In-memory | DOM/HTTP parity | PENDING (E2E browser) |
| `F26` | Build Log, Cancel, Retry & History | `app-controller.js`, `build-engine.js` | `#bcCancel`, `#bcRetry`, `#histClear`, `#logCopy`, `#logSave`, `#logClear` | `EventManager` | `localStorage(h2a-history, uab-build-history-v1)` | Unit tested (`UniversalBuildEngine`) | PASS |
| `F27` | Finished APK Dialog & Report | `index.html`, `app-controller.js`, `export-service.js` | `#doneDlg`, `#doneDl`, `#doneShare`, `#doneSummary`, `#doneReport` | `<dialog>`, Blob | Session | DOM/HTTP parity | PENDING (E2E browser) |
| `F28` | Guide, Privacy Policy & Checklists | `index.html`, `app-controller.js` | `#guideDlg`, `#gpMatch`, `#gpCopy`, `#gpSave`, `#gpPage`, `#gReset` | `<dialog>` | `localStorage` | DOM/HTTP parity | PENDING (E2E browser) |
| `F29` | Embedded Browser Self-Test Suite | `app-controller.js`, `05-studio-and-self-test.js` | `#testBtn` | Built-in `T(...)` runner | Session | Syntax verified; needs browser | PENDING |
| `F30` | Embedded MCP Server & Agent Kit | `04-mcp-and-agent-kit.js`, `05-studio-and-self-test.js` | `#mcpBtn` (via Settings > Dev Tools) | Base64 Python & `server.mjs` | Static payload | Syntax verified | PENDING |
| `F31` | Web / PWA Export (New) | `src/platforms/web/` | Universal Panel & `scripts/build-all.js` | `createZip`, SW, Manifest | Project files | Unit & CLI build tested | PASS |
| `F32` | Universal Build Engine (New) | `src/core/build-engine.js` | `#universalBuilderRoot` | `EventManager`, `ErrorHandler` | `localStorage(uab-build-history-v1)` | Unit tested (queue/cancel/retry/verify) | PASS |
| `F33` | Automatic Project Analyzer (New) | `src/services/validation-service/project-analyzer.js` | Universal Panel (`Alt+A`) | `path-safety.js`, `bytes.js` | Read-only | Unit tested | PASS |
| `F34` | Reactive State Store & Undo/Redo (New) | `src/core/state-management/store.js` | Programmatic API | `EventManager` | In-memory | Unit tested | PASS |
| `F35` | Project Template Manager (New) | `src/features/template-manager/templates.js` | Programmatic API | `bytes.js` | Built-in templates | Unit tested | PASS |

---

## Feature Dependency Graph

```mermaid
flowchart TD
  HTML["index.html (423 DOM IDs)"] --> EH["early-head.js (guard, tick, theme)"]
  HTML --> CSS["src/styles/01..05.css"]
  HTML --> EB["early-body.js"]
  HTML --> AC["apk-core.js + dex-payload.js"]
  AC --> APP["app-controller.js (legacy engine + packagers)"]
  APP --> ENH["enhancements/01..06.js"]
  HTML --> MAIN["src/main.js (ES Module Entry)"]
  MAIN --> UAB["src/app.js (Composition Root)"]
  UAB --> CORE["src/core/ (Events, Config, State, Logger, Errors, Plugins, Projects, BuildEngine)"]
  CORE --> PLAT["src/platforms/ (android, windows, macos, linux, ios, web)"]
  CORE --> SVC["src/services/ (analyzer, file, compiler, signing, export, build, notify, process, update)"]
  SVC --> UTILS["src/utils/ (bytes, path-safety, zip-utils)"]
  PLAT --> UTILS
  MAIN --> PANEL["src/components/universal-panel/"]
  PANEL --> UAB
  PANEL -. "reads H2A_files / DOM metadata" .-> APP
```

#### Key Dependency Rules
- `src/utils/*` has **zero internal dependencies** (pure leaf modules, runnable in browser and Node.js).
- `src/core/*` depends only on `src/utils/*` (never touches DOM directly).
- `src/platforms/*` depends on `src/utils/*` and `adapter-contract.js`; UI delegation gracefully checks `typeof document !== 'undefined'`.
- `src/components/universal-panel/` reads legacy state strictly via `src/services/build-service/build-service.js` to avoid tight coupling.
- `scripts/*` (Node CLI) reuses `src/app.js`, `src/platforms/*`, `src/services/*`, and `src/utils/*` directly with zero duplication.

---

## Existing Architecture (Baseline Monolith vs Extracted Core)

Before modularization, `html-to-apk-ui-bold.html` combined 1,326 lines of changelog comments, 56 `<style>` blocks, 235 `<script>` blocks, precompiled Android bytecode (`DEX_B64`), a prebuilt Windows stub executable (`EXE_STUB_B64`), an embedded Python MCP server (~77 KB base64), and a Playwright automation kit (~33 KB) inside a single 1,785,292-byte HTML file.

#### Extracted Module Sizes (Actual Disk Values)

| Layer | Total / Largest Files | Notes |
| --- | --- | --- |
| HTML Entry | `index.html` (98.3 KB) | Exact DOM preserved (422 original IDs + `#universalBuilderRoot`) |
| Styles | `src/styles/01..05.css` (119.2 KB) | Base (76.8 KB) + patches + enhancements + bold theme + Universal panel |
| Pure-JS Android Engine | `apk-core.js` (37.4 KB) + `dex-payload.js` (46.8 KB) | Standalone, verified inside Node.js and browser |
| Main App Controller | `app-controller.js` (861.0 KB) | Preserved IIFE containing Windows/macOS/Linux/iOS/Play/Store/Preview/Lint |
| Enhancement Layers | `enhancements/01..06.js` (467.8 KB) | 6 logical files preserving exact execution order |
| New Modular ES6 Core | `core/`, `platforms/`, `services/`, `utils/`, `components/` (~82 KB) | Clean decoupled modules shared across Browser & Node CLI |

---

## Architecture Analysis

#### Current Architecture (Single-File Monolith)

`html-to-apk-ui-bold.html` packs every layer into one 14,834-line document:

1. **Changelog Header** (`L1–L1326`): Version history comments.
2. **Document Head** (`L1327–L2268`): CSP meta tag, early iframe-clickjack guard, shared `window.h2aTick` scheduler, theme bootstrap, base CSS (`L1346–L2238`), and 8 CSS patch blocks.
3. **HTML Body Markup** (`L2269–L2955`): Header, Promo, File Manager, App Details, Permissions, Icon Editor, Key Manager, Build Targets, Preview, Log/History, Settings helpers, and 5 `<dialog>` modals (`fedit`, `doneDlg`, `guideDlg`, `spDlg`, `pwDlg`).
4. **Binary Build Engine (`ApkCore`)** (`L2956–L3893`): Pure-JS module returning ZIP, AXML, Protobuf XML, ARSC, DER/X.509, APK v2 signing, JAR v1 signing, APK/AAB builders & verifiers, followed by `DEX_B64`.
5. **Application Controller & Platform Packagers** (`L3894–L11727`): Single large IIFE housing UI state, IndexedDB/localStorage, icon/store graphics, Windows `.exe` stub (`EXE_STUB_B64`) & PE injector, MSIX, Linux `.tar.gz`, macOS `.app.zip`/`.dmg`/verifier, iOS exports, Java WebView sources, self-tests, Paste/MD/TS, Preview, Linter, and `doneDlg`.
6. **Layered Enhancement Patches** (`L11728–L14832`): ~200 self-executing `<script>` and `<style>` blocks adding features, accessibility tweaks, MCP server, agent kit, APK permission comparison, pick-builds, and UI bold theme.

##### Strengths
- Zero external runtime dependencies; works completely offline in a browser.
- Genuine pure-JS binary packagers and cryptographic signing/verification.
- Strong security baseline: CSP header, clickjack guard, SHA-256 verification of optional TypeScript compiler, damaged-data backups.
- Clean DOM ID hygiene: 422 unique IDs, 0 duplicates.

##### Pain Points
- 14,834 lines in one file prevents code review, modular testing, and parallel development.
- Binary blobs (`DEX_B64`, `EXE_STUB_B64`, base64 MCP server) bloat source editing.
- 56 scattered `<style>` blocks and 235 `<script>` blocks obscure ownership and execution order.
- No centralized platform-independent Universal Build Engine for multi-target orchestration.
- No Web/PWA export adapter or modern CLI/test runner integration.
- No native toolchain config generators (Capacitor, Electron Builder, Flatpak/Snap).

#### Target Modular Architecture

```
application builder/
├── html-to-apk-ui-bold.html          # Original untouched file (reference)
├── backups/
│   └── html-to-apk-ui-bold.original.html  # Verified SHA-256 backup
├── index.html                        # Clean modular entry shell
├── package.json                      # Scripts & optional packaging deps
├── README.md, LICENSE, .gitignore, .env.example
├── public/                           # Static icons, assets, legacy manifests
├── src/
│   ├── main.js                       # App bootstrap & module loader
│   ├── app.js                        # Root app wiring & Universal Builder integration
│   ├── core/                         # Event bus, config, project manager, build engine, plugin manager, error handler
│   ├── components/                   # Header, dashboard, modals, universal build panel, common UI
│   ├── features/                     # Extracted feature modules & preserved enhancement layers
│   ├── platforms/                    # Independent adapters: android, windows, macos, linux, ios, web
│   ├── services/                     # Build, file, compiler, signing, validation/analyzer, export services
│   ├── utils/                        # Byte, CRC32, ZIP, crypto, path-safety, DOM helpers
│   ├── hooks/                        # Lifecycle & build hooks
│   ├── styles/                       # Base CSS, modular component CSS, theme/polish CSS
│   └── types/                        # JSDoc / TypeScript declaration contracts
├── build/                            # Platform packaging templates (android, windows, macos, linux, ios)
├── scripts/                          # build-all.js, validate-project.js, environment-check.js, serve.js
├── tests/                            # unit/, integration/, e2e/, platform/ (Node built-in test runner)
└── docs/                             # audit/ (7 Phase 1 docs) + platform/user/release guides
```

#### Migration Strategy: Zero-Regression Modular Extraction

Rather than rewriting 11,000+ lines of battle-tested pure-JS binary packagers and 200+ DOM patch listeners in one risky pass:
1. Extract the exact HTML markup, base CSS, layered CSS, `ApkCore`, `DEX_B64`, main app controller, and enhancement layers into cleanly organized modules under `src/` with **deterministic load order** so 100% of existing behavior and all 422 DOM IDs remain intact.
2. Add **clean ES module abstractions** alongside them: `src/core/*`, `src/platforms/*` (all 6 platform adapters including new Web/PWA exporter), `src/services/validation-service/project-analyzer.js`, `src/components/universal-panel/*`, and `build/*` native packaging templates.
3. Verify parity via automated Node tests checking every original DOM ID, button, dialog, `<style id>`, `<script id>`, binary primitive, and HTTP serving of every module.

---

## Dependency Report

#### Runtime Dependencies (Browser App)

**Count: 0 required external runtime packages.**

The existing application relies exclusively on standard Web Platform APIs:
- **DOM / HTML5**: `<dialog>`, Drag & Drop, File API, FileReader, Blob, URL.createObjectURL
- **Cryptography**: `crypto.subtle` (RSA-PSS/RSASSA-PKCS1-v1_5, SHA-256, SHA-1)
- **Compression**: `CompressionStream` / `DecompressionStream` (`deflate-raw`, `gzip`)
- **Graphics**: HTML5 `<canvas>` 2D, `toBlob` / `toDataURL`
- **Storage**: `localStorage`, `IndexedDB` (`h2a-files`, `h2a-compiler`)
- **Clipboard / Share**: `navigator.clipboard`, `navigator.share` (with fallbacks)

#### Optional External Network Dependencies

| Resource | Usage | Security Control |
| --- | --- | --- |
| `https://cdn.jsdelivr.net/npm/typescript` / `https://unpkg.com/typescript` | Optional on-demand TS/JSX compiler download when user clicks "Download compiler" | Verified against hardcoded SHA-256 hash (`checkHash` / `isOfficialTs`) before executing |
| `https://play.google.com/store/apps/details?id=...` | User-initiated link to check package ID availability on Google Play | Opened externally only on click |

#### Modular Build / Test / CLI Dependencies

| Tool | Required? | Detected Version | Usage |
| --- | --- | --- | --- |
| Node.js | Yes (CLI, server, tests) | `v26.5.0` | Runs `scripts/*.js` and built-in `node --test` suite |
| npm | Optional | `11.17.0` | Optional installation of native packaging tools |
| Python | Optional (MCP server) | `3.14.6` | Running the embedded stdio MCP server |
| Java / JDK | Optional (Android Gradle / jarsigner) | `1.8.0_345` + JDK 21 (`JAVA_HOME`) | Native Android signing / Gradle builds |
| `adb` | Optional (Android device testing) | Present (`C:\tools\platform-tools\adb.exe`) | Installing/testing APKs on device/emulator |
| Capacitor / Gradle / Android SDK | Optional (Native Android/iOS wrapper) | Not installed (`ANDROID_HOME` unset) | Native Gradle AAB/APK & Xcode projects |
| Electron / Electron Builder | Optional (Native desktop EXE/MSI/DMG/PKG/AppImage/DEB/RPM) | Not installed | Native desktop installers |
| NSIS / WiX / MakeAppx / SignTool | Optional (Windows native installers & signing) | Not installed | Signed EXE/MSI/MSIX installers |
| Playwright | Optional (Browser E2E / Agent Kit) | Not installed | Full headless browser automation |
| Xcode / macOS codesign / notarytool | Optional (iOS/macOS signing) | Unavailable on Windows | iOS IPA & notarized macOS apps |

#### Security Note on Dependencies
- Zero supply-chain bloat in the default offline runtime.
- Optional `package.json` entries for `electron-builder`, `@capacitor/core`, `@capacitor/cli`, `vite`, and `vitest` are kept strictly documented / optional so the modular app runs, builds Web/PWA + browser-engine artifacts, and passes automated tests with zero network access.

---

## Platform Compatibility Matrix

| Platform | Target Formats | Built-in Browser Engine (Zero External Tools) | Native Toolchain Pipeline (Config & CLI Bridge) | Windows Host Status | External Requirements for Full Release |
| --- | --- | --- | --- | --- | --- |
| **Android** | APK (signed v2), AAB (JAR v1), Play Project `.zip`, Universal/ABI APKs | **Yes** — `ApkCore` + `DEX_B64` builds signed APK, `.aab`, Play `.zip` | **Yes** — `build/android/` Capacitor & Gradle templates + `scripts/environment-check.js` | Browser engine: **READY**; `adb` & JDK 21: **PRESENT**; Gradle/Android SDK: **NOT INSTALLED** | Android SDK (`ANDROID_HOME`), Gradle, upload keystore (env vars) for Play Store native builds |
| **Windows** | EXE (portable stub), MSIX, ZIP bundle, MSI, NSIS installer | **Yes** — `EXE_STUB_B64` PE injector + MSIX packager + Unblock helper | **Yes** — `build/windows/` Electron Builder config (NSIS/MSI/portable/MSIX) | Browser engine: **READY**; NSIS/WiX/MakeAppx/SignTool: **NOT INSTALLED** | Electron Builder or NSIS/WiX, Windows SDK `makeappx`, Authenticode cert (`WIN_CSC_LINK`) |
| **macOS** | `.app` in `.zip`, `.dmg` (HFS+/UDIF + verifier), PKG, ZIP, Universal | **Yes** — ICNS, `.DS_Store`, `bplist`, `macAlias`, UDIF `.dmg` + verifier | **Yes** — `build/macos/` Electron Builder config (DMG/PKG/ZIP/arm64+x64/Hardened Runtime/entitlements) | Browser engine: **READY**; macOS signing/notarization: **UNAVAILABLE ON WINDOWS** | macOS host, Apple Developer ID cert, `notarytool` credentials, Xcode CLT |
| **Linux** | `.tar.gz`, AppImage, DEB, RPM, Flatpak, Snap | **Yes** — `.tar.gz` with launcher script, `.desktop` entry, icon | **Yes** — `build/linux/` Electron Builder + Flatpak + Snap metadata | Browser engine: **READY**; AppImage/DEB/RPM/Flatpak/Snap builders: **NOT INSTALLED** | Linux host or Docker for native AppImage/DEB/RPM/Flatpak/Snap packaging |
| **iOS** | Web App `.zip`, Xcode Kit `.zip`, Capacitor iOS project, IPA | **Yes** — iOS web app `.zip` & Xcode kit `.zip` | **Yes** — `build/ios/` Capacitor iOS & entitlements/Info.plist templates | Project generation: **READY**; Xcode/IPA/Signing: **UNAVAILABLE ON WINDOWS** | **macOS + Xcode + Apple Developer account + provisioning profile** (explicitly communicated in UI & docs) |
| **Web / PWA** | Static HTML/CSS/JS, PWA (`manifest.webmanifest`, `sw.js`), ZIP | **Yes** — Built-in Web/PWA exporter (`src/platforms/web/`) | **Yes** — CLI `scripts/build-all.js --target=web` produces real output artifacts & validates them | **FULLY READY & TESTED** | None (HTTPS recommended when deploying Service Workers) |

#### Honesty & Verification Guarantee
- Unavailable native toolchains are **explicitly reported as `UNAVAILABLE` / `NOT INSTALLED`** by `scripts/environment-check.js` and the Universal Build Engine UI.
- Build success is **never** reported unless the actual build step completes without error and the expected output artifact exists and passes verification.

---

## Platform Audit

Live audit from `node scripts/environment-check.js` on `win32 (x64)`:

| Platform | Built-in Engine | Native Toolchain Status | Missing / Required Externals |
| --- | --- | --- | --- |
| **Web / PWA** | READY (ZIP + Manifest + SW verified) | READY | None |
| **Android** | READY (`ApkCore` signed APK v2 & AAB JAR v1 verified) | `BUILTIN_ONLY` (`adb` 1.0.41 & JDK 21 present) | `ANDROID_HOME`, `gradle`, `sdkmanager` |
| **Windows** | READY (embedded `.exe` stub & `.msix` packager) | `BUILTIN_ONLY` | `electron-builder`, `makensis`, `wix`, `makeappx`, `signtool` |
| **macOS** | READY (`.app.zip` & `.dmg` UDIF + verifier) | `BUILTIN_UNAVAILABLE_SIGNING` | macOS host, Apple Developer ID cert, `notarytool` |
| **Linux** | READY (`.tar.gz` + `.desktop` launcher) | `BUILTIN_ONLY` | Linux host / Docker for AppImage/DEB/RPM/Flatpak/Snap |
| **iOS** | READY (Web App `.zip`, Xcode Kit `.zip`, Capacitor config) | `PROJECT_GEN_ONLY` | **macOS + Xcode + Apple Developer account** |

---

## Security Audit

#### Automated Scan Summary

Scanned all new ES modules (`src/core/`, `src/platforms/`, `src/services/`, `src/components/`, `src/utils/`, `src/hooks/`):
- **Zero** `eval()` calls (matches in `project-analyzer.js` are detection regexes only).
- **Zero** `new Function()` calls.
- **Zero** `document.write()` calls (match in `project-analyzer.js` is a detection regex only).
- **Zero** hardcoded signing credentials, private keys, or API tokens (verified by `tests/integration/parity.test.js`).
- `universal-panel.js` uses `innerHTML = ''` solely to clear nodes before building DOM safely with `document.createElement` and `document.createTextNode` (zero XSS sink).

#### Controls Implemented
1. **CSP Header**: `object-src 'none'; base-uri 'none'; form-action 'none'` in `index.html`.
2. **Clickjack Guard**: Preserved in `src/core/bootstrap/early-head.js`.
3. **Path Traversal & Archive Validation**: `src/utils/path-safety.js` rejects `..`, absolute paths, drive letters, NUL bytes, Windows reserved names, illegal chars, and case collisions.
4. **HTTP Server Hardening**: `scripts/serve.js` returns `403 Forbidden` on traversal attempts and sends `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `X-Frame-Options: SAMEORIGIN`.
5. **Credential Stripping & Redaction**: `ConfigurationManager` strips secret keys; `signing-service.js` and `logger.js` redact credential patterns.
6. **Safe Subprocess Execution**: `scripts/environment-check.js` and `src/services/process-service/process-guard.js` disallow arbitrary shell string interpolation.
7. **Supply-Chain Integrity**: Optional TypeScript CDN compiler download is verified by SHA-256 before execution.

#### Residual Risks (Documented)
- Browser-side `localStorage` is readable by same-origin scripts; signing key JSON exports should always remain password-protected.
- Legacy `early-body.js` contains pre-existing `innerHTML` assignments for static internal markup; future passes can gradually convert those to DOM builders.
- Imported untrusted project HTML runs inside a sandboxed preview `iframe`, never in the parent builder origin.

---

## Performance Audit

#### Size & Load Profile

| Artifact | Size | Optimization Notes |
| --- | ---: | --- |
| Original monolith (`html-to-apk-ui-bold.html`) | 1,785 KB | Single-file parse on every edit & load |
| Modular `index.html` | 98 KB | 94.5% smaller entry document |
| Styles (`01..05.css`) | 119 KB | Parallelizable browser HTTP requests & cacheable separately |
| Core ES Modules (`core/`, `platforms/`, `services/`, `utils/`, `components/`) | ~82 KB | Lightweight, zero external dependencies |
| Legacy `app-controller.js` | 861 KB | Dominated by embedded Windows `.exe` stub (base64) & self-tests |
| `04-mcp-and-agent-kit.js` | 136 KB | Embedded Python MCP server + Playwright kit (candidate for lazy load in Phase 2) |

#### Measured Benchmarks (Node.js v26.5.0 on Windows x64)
- **Full automated test suite (all 20+ tests)**: `1.96 s`
- **Web/PWA CLI build (`index.html` → compressed verified `.zip`)**: `68 ms`
- **Native config generation (5 platforms)**: `<= 1 ms` each
- **Pure-JS signed Android APK + AAB build & cryptographic verify**: `~489 ms`
- **Static project validation**: `144 ms`

#### Recommended Next Optimizations
1. Extract embedded `EXE_STUB_B64` (Windows) and base64 MCP server into lazy-fetched `public/assets/` blobs so initial browser boot drops from ~1.5 MB to < 450 KB.
2. Move large image optimization and project analysis scanning into `src/workers/` Web Workers for multi-thousand-file imports.
3. Add HTTP compression (`gzip`/`brotli`) and `ETag` caching in production hosting.

---

## Testing Baseline

#### Baseline Inventory (Pre-Migration)
Recorded on `html-to-apk-ui-bold.html` (SHA-256: `CA93B0E162FC1352C12DE2D0351C00BF1686062F48F7C061B2189163DAFFFD0D`):

| Check | Baseline Value | Status |
| --- | --- | --- |
| File exists & readable | 1,785,292 bytes / 14,834 lines | PASS |
| Unique DOM IDs | 422 unique / 0 duplicates | PASS |
| `<style>` blocks | 56 blocks (1,321 lines) | RECORDED |
| `<script>` blocks | 235 blocks (11,694 lines) | RECORDED |
| `<button>` count | 146 | RECORDED |
| `<input>`/`<select>`/`<textarea>` count | 126 | RECORDED |
| `<dialog>` count | 5 (`fedit`, `doneDlg`, `guideDlg`, `spDlg`, `pwDlg`) | RECORDED |
| `window.*` exports | 67 | RECORDED |
| Built-in browser self-test (`T(...)` suite) | Present at L8240–L9405 | NOT RUN IN HEADLESS BROWSER (Playwright not installed) |
| Node.js automated test suite | None existed pre-migration | TO BE CREATED |
| Native Android Gradle build | Unavailable (no Android SDK / Gradle) | UNAVAILABLE |
| Native Windows NSIS/WiX/MSIX signing | Unavailable (no makensis/wix/makeappx/signtool) | UNAVAILABLE |
| Native macOS / iOS Xcode builds | Unavailable on Windows host | UNAVAILABLE |

#### Post-Migration Verification Targets
1. Every baseline DOM ID (`422`), `<button>` (`146`), `<input>`/`<select>`/`<textarea>` (`126`), and `<dialog>` (`5`) is present in the modular app.
2. Every extracted JS module passes `node --check` / syntax validation.
3. Core pure-JS build engine functions (`crc32`, `stringPool`, `encodeAxml`, `manifestTree`, `buildArsc`, `buildZip`, `readZip`, `der`, `exeVersionInfo`, `exeRsrc`, `peChecksum`, `buildExe`/`parseExe`, `tarBytes`, `msixVersion`, `msixIdentity`) pass real Node.js unit tests.
4. Web/PWA export generates real HTML, `manifest.webmanifest`, `sw.js`, and valid ZIP archive on disk.
5. Security tests verify path-traversal blocking, secret detection, and archive path validation.
6. Local HTTP server (`scripts/serve.js`) serves `index.html` and every referenced CSS/JS asset with HTTP 200 and proper MIME types & security headers.

---

## Migration Plan — Single File to Universal Cross-Platform App Builder

#### Principles
1. **Zero Feature Loss**: Preserve every single one of the 422 DOM IDs, 146 buttons, 126 inputs, 5 dialogs, 56 `<style>` blocks, 235 `<script>` blocks, `DEX_B64`, `EXE_STUB_B64`, MCP server, Playwright kit, and self-test suite.
2. **Untouched Original**: `html-to-apk-ui-bold.html` stays intact at root and backed up at `backups/html-to-apk-ui-bold.original.html` (SHA-256 verified).
3. **Incremental Verification**: Validate each extraction and new subsystem with automated checks before proceeding.

#### Phase Sequence

| Stage | Goal | Key Deliverables | Verification Gate |
| --- | --- | --- | --- |
| 1 | Codebase Audit & Backup | `backups/`, 7 docs in `docs/audit/` | SHA-256 backup match; 422 IDs & 291 blocks mapped |
| 2 | Automated Extraction | `src/styles/*`, `src/platforms/android/apk-core.js`, `src/platforms/android/dex-payload.js`, `src/app/legacy-main.js`, `src/features/enhancements/*`, `index.html`, `public/` | Automated parity test confirms 100% of DOM IDs, `<style id>`, `<script id>`, and JS syntax pass |
| 3 | Core Modular Architecture | `src/core/` (`event-manager`, `configuration`, `project-manager`, `plugin-manager`, `error-handler`, `build-engine`, `application`) | Unit tests for event bus, config, queue, cancel, retry, history |
| 4 | Platform Adapters (All 6) | `src/platforms/{android,windows,macos,linux,ios,web}/adapter.js` + Web/PWA exporter + native packaging configs in `build/` | Platform tests validate real Web/PWA export, pure-JS engine primitives, and honest env detection |
| 5 | Services & Analyzer | `src/services/validation-service/project-analyzer.js`, `security-service.js`, `file-service.js`, `export-service.js` | Unit tests for single-file & multi-file analysis, secret scan, path traversal guard |
| 6 | Universal Build UI & UX | `src/components/universal-panel/` non-intrusive dock/panel wired into existing UI (preserving every original section & button) | HTTP E2E check verifies all assets load with 200 OK & zero missing references |
| 7 | CLI Scripts & Tooling | `scripts/environment-check.js`, `scripts/validate-project.js`, `scripts/build-all.js`, `scripts/serve.js`, `package.json`, `.env.example`, `.gitignore` | Scripts execute cleanly on Node v26.5.0 |
| 8 | QA Suite & Docs | `tests/{unit,integration,e2e,platform}/`, `FEATURE_MIGRATION_MATRIX.md`, `README.md`, platform & release guides in `docs/` | `node --test` passes; accurate reporting of unavailable external toolchains |

#### Rollback Strategy
- Original `html-to-apk-ui-bold.html` remains completely unmodified.
- `backups/html-to-apk-ui-bold.original.html` provides an immutable verified snapshot.

---

## Migration Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| **Phase 1: Audit & Backup** | SHA-256 backup, complete audit docs, `feature-inventory.json`, dependency graph | **DONE** |
| **Phase 2: Zero-Loss Extraction** | Extract HTML, 56 CSS blocks, 235 JS blocks, `ApkCore`, `DEX_B64`, favicon into clean folders; verify 422/422 DOM IDs | **DONE** |
| **Phase 3: Core Modular Architecture** | `EventManager`, `ConfigurationManager`, `ErrorHandler`, `PluginManager`, `ProjectManager`, `UniversalBuildEngine`, `StateStore`, `Logger`, Services, 6 Platform Adapters, Web/PWA Exporter, Project Analyzer, Templates | **DONE** |
| **Phase 4: CLI, Security & QA** | `serve.js`, `environment-check.js`, `validate-project.js`, `build-all.js`, unit/integration/e2e/platform/regression tests | **DONE** |
| **Phase 5: Deep Legacy Decomposition (Future)** | Progressively break `app-controller.js` into independent ES modules (`windows/pe-packer.js`, `windows/msix.js`, `macos/dmg.js`, `linux/tar.js`, `store-assets/`, `device-preview/`, `linter/`) with Playwright regression gates on each slice | **PLANNED** |
| **Phase 6: Lazy Binary Assets & Workers (Future)** | Move `EXE_STUB_B64` & MCP Python server into `public/assets/` loaded on demand; offload analyzer & image compression to `src/workers/` | **PLANNED** |
| **Phase 7: CI Native Matrix (Future)** | GitHub Actions matrix running Linux (AppImage/DEB/RPM), Windows (NSIS/MSI/MSIX), macOS (DMG/PKG/notarize + iOS Xcode Archive), and Android (Gradle AAB) | **PLANNED** |
