# Guide

Details for every platform, for development and for releases. For a quick start see the [README](../README.md).

- [First-launch warnings](#first-launch-warnings)
- [Installation Guide](#installation-guide)
- [Development Guide](#development-guide)
- [Universal Build Guide](#universal-build-guide)
- [Android Build Guide](#android-build-guide)
- [Windows Build Guide](#windows-build-guide)
- [macOS Build Guide](#macos-build-guide)
- [Linux Build Guide](#linux-build-guide)
- [iOS Build Guide](#ios-build-guide)
- [Security Policy & Architecture](#security-policy--architecture)
- [Troubleshooting](#troubleshooting)
- [Release Checklist](#release-checklist)
- [Known Limitations](#known-limitations)

---

## First-launch warnings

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
- `npm run test:mcp` — Every MCP tool over real JSON-RPC, in a hidden browser and the hidden Mac app

---

## Universal Build Guide

#### Workflow

`Project Import (Single HTML or Multi-file / ZIP)` → `Analyze Project (Alt+A)` → `Select Platforms` → `Configure & Validate` → `Build & Verify` → `Export Report & SHA256SUMS.txt`

#### Browser Builds (Zero External Tools)
1. Start `node scripts/serve.js` and open `http://127.0.0.1:4173/`.
2. Import a single `.html` file, multi-file folder, or `.zip` (or click **Try an example**).
3. Use any original build button (`Build APK`, `Make .aab`, `Windows app (.exe)`, `Microsoft Store (.msix)`, `Linux app (.tar.gz)`, `Mac app (.app in .zip)`, `Mac disk image (.dmg)`, `iOS web app (.zip)`, `Xcode kit (.zip)`).
4. Or use the **Universal Cross-Platform App Builder** panel below to export a verified **Web / PWA (.zip)**, export native packaging configs, queue targets, inspect logs, and download `universal-build-report.json` + `SHA256SUMS.txt`.

#### Command Line

```bash
node scripts/uab.js build ./my-site --name "My App" --id com.me.app              # everything
node scripts/uab.js build ./my-site --targets macos:dmg,windows:exe --icon a.png # some formats
node scripts/uab.js build ./my-site --targets macos --test                       # on a Mac: also open the .dmg and start the app
node scripts/uab.js                                                              # all options
```

Files go to `dist/` with `SHA256SUMS.txt`. If `dist/` already holds other files, they go to `apps/`. Hidden files (`.env`, `.git`), key files, `node_modules` and finished installers are never packed. Tests, documents, `README`, `package.json` and folders such as `android` or `desktop` are left out when no page uses them; the build says which. Pack them with `--keep docs,tests`, `--keep all` or `"keep": ["docs"]` in `uab.json`. The name comes from `package.json` (`productName`), the page title or the folder, and the icon from the project itself; `--name` and `--icon` win. For a React, Vue, Vite or Angular project run its own build first; the finished pages are then found by themselves. Missing files and wrong capital letters are listed as warnings. The Android signing key is kept in `~/.universal-app-builder/keys/`; back it up, because updates need the same key.

`node scripts/build-all.js --config-only` still writes the native toolchain configs.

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

## Files that your app saves

Download links, `a.download`, `blob:` and `data:` addresses and `navigator.share({ files })` work in finished apps without changes to your code. When an app uses any of these, the builder adds a small script, `uab-save.js`, to the packed copy; your own files stay as they are.

| Platform | Where a saved file goes |
| --- | --- |
| **Android** | The **Downloads** folder. On Android 9 and older, the app's own folder. Files given to `navigator.share()` are saved there too. |
| **iPhone, Xcode app** | The share sheet opens: choose **Save to Files**. |
| **iPhone, Home Screen web app** | The share sheet opens. If iOS wants another tap first, a bar with **Save or share** appears. |
| **Mac** | A Save window, or straight to Downloads if you choose that. |
| **Windows, Linux** | The Downloads folder of Edge or Chrome. |

`showSaveFilePicker()` works only on Windows and Linux. Use a download link as well.

An app that was built before this change must be built again.

---

## macOS Build Guide

#### Option 1: Built-in Browser Packager (Ready Now)
- **Native app**: a small Swift program shows your files in the Mac's own web view. It has menus, dialogs, downloads, printing, zoom, full screen and saved data, and runs on Apple Silicon and Intel with macOS 12 or newer.
- **`.dmg`**: compressed disk image with a drag-to-Applications window. Made in the browser or by the command line, on any system.
- **Signature**: ad-hoc, made by this project. It is not an Apple Developer ID and the app is not notarized, so after a download macOS asks once: **System Settings → Privacy & Security → Open Anyway**.
- To change the native program, edit `native/macos/Host.swift` and run `npm run build:mac-host` on a Mac.

#### Option 2: Native Packaging, Signing & Notarization (Requires macOS)
Use `build/macos/electron-builder.json` and `build/macos/entitlements.mac.plist` on a **macOS host**:
- Targets: `dmg`, `pkg`, `zip`
- Architectures: `universal`, `arm64` (Apple Silicon), `x64` (Intel)
- Hardened Runtime enabled
- Set `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_TEAM_ID`, and `APPLE_APP_SPECIFIC_PASSWORD` via environment variables for signing and `notarytool` notarization.

---

## Linux Build Guide

#### Option 1: Built-in Browser Packager (Ready Now)
- **`.deb`**: package for Debian, Ubuntu and Mint; opens in an installed Chrome, Chromium, Edge or Brave.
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
- **Xcode Kit `.zip`**: A finished Xcode project (`WebApp.xcodeproj`) with your files in `www/`, the icon, the privacy manifest and the permission texts your code needs.
- **Capacitor iOS Config**: `build/ios/capacitor.config.json` (or via Universal Panel `mode=config`).

#### Finalizing on macOS
1. Unzip the kit and double-click `WebApp.xcodeproj`.
2. Configure your Bundle Identifier (must not be `com.example.*`).
3. Choose your team: WebApp > Signing & Capabilities (never commit certificates).
4. Test on Simulator and a physical device.
5. **Product → Archive**, then upload from the Organizer. Without a Mac, the kit from the app window also holds a GitHub workflow that builds and uploads to TestFlight; see `README-TESTFLIGHT.txt`.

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
4. **Native Linux Packaging**: Requires a Linux host or Docker container for AppImage, RPM, Flatpak, and Snap packages. The built-in `.deb` was checked for structure, not installed on a Linux machine.
   **Windows and Linux apps** open in a browser that is already installed; only the Mac app has its own window.
5. **Browser tests**: `npm run test:browser` drives every feature through its real buttons and opens the files it saves (49 checks, in four windows at once). It needs Playwright, which is not a dependency: `npm i --no-save playwright && npx playwright install chromium`. The TypeScript/JSX check (`F08`) downloads the compiler, so it runs only when named: `npm run test:browser -- F08`.
6. **Legacy Monolithic Controller**: `src/features/legacy-app/app-controller.js` (861 KB) remains safely encapsulated in its original IIFE to guarantee zero regressions until Playwright E2E gates exist for incremental decomposition.
7. **Installation & Runtime Verification**: The Universal Build Engine explicitly leaves `installationTested`, `runtimeTested`, and `releaseReady` as `false` until real device/installer verification is executed.
