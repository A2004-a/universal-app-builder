<p align="center">
  <img src="./public/icons/generated/icon-192.png" alt="" width="96">
</p>

<h1 align="center">Universal App Builder</h1>

<p align="center">
  <b>Turn a folder of web files into real apps for Mac, Windows, Android, Linux, iPhone and the web.</b><br>
  Free, works offline, nothing to install. Your files never leave your computer.
</p>

<p align="center">
  <a href="https://github.com/A2004-a/universal-app-builder/actions/workflows/ci-and-release.yml"><img src="https://github.com/A2004-a/universal-app-builder/actions/workflows/ci-and-release.yml/badge.svg?branch=main" alt="Test status"></a>
  <a href="https://github.com/A2004-a/universal-app-builder/releases/latest"><img src="https://img.shields.io/github/v/release/A2004-a/universal-app-builder?color=1c5fd0" alt="Latest release"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f172a" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#use-it-with-an-ai-assistant">AI assistants</a> ·
  <a href="./docs/GUIDE.md">Guide</a> ·
  <a href="./CHANGELOG.md">What's new</a>
</p>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="./public/screenshots/build-light.png">
  <img src="./public/screenshots/build-dark.png" alt="The Build step, with one card for each platform">
</picture>

## What it makes

| Platform | Files | Good to know |
| --- | --- | --- |
| **Mac** | `.dmg`, `.app` | Native app for Apple Silicon and Intel, macOS 12 or newer |
| **Windows** | `.exe`, share `.zip`, `.msix` | One file, nothing to install. Uses Edge or Chrome, which must be on the computer |
| **Android** | `.apk`, `.aab` | Signed, ready for a phone or Google Play. No Android SDK needed |
| **Linux** | `.deb`, `.tar.gz` | Needs Chrome, Chromium, Edge or Brave on the computer |
| **iPhone, iPad** | Xcode project, Home Screen app | Open it on a Mac, choose your team, press Run. Apple requires a developer account for the App Store |
| **Web** | PWA `.zip` | Installable and works offline once it is on an HTTPS site |

Every file is checked after it is made: contents, checksum and, where there is one, the signature.

## Download

Version 0.1.2 of the builder itself. All files and checksums are on the [release page](https://github.com/A2004-a/universal-app-builder/releases/tag/v0.1.2).

| | Download | Size |
| --- | --- | ---: |
| **Mac** | [`.dmg`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.2/universal-app-builder-v0.1.2-macos.dmg) | 3.7 MB |
| **Windows** | [`.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.2/universal-app-builder-v0.1.2-win-x64.zip) or [`.exe`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.2/universal-app-builder-v0.1.2-win-x64.exe) | 1.2 or 2.7 MB |
| **Android** | [`.apk`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.2/universal-app-builder-v0.1.2.apk) | 1.5 MB |
| **Linux** | [`.deb`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.2/universal-app-builder-v0.1.2-linux.deb) or [`.tar.gz`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.2/universal-app-builder-v0.1.2-linux.tar.gz) | 1.5 or 1.3 MB |
| **Your own site** | [PWA `.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.2/universal-app-builder-v0.1.2-pwa.zip) | 1.4 MB |

The apps are not registered with Apple or Microsoft, so the first start shows a warning:

- **Mac:** open the app once, then choose **System Settings → Privacy & Security → Open Anyway**.
- **Windows:** choose **More info → Run anyway**. If it says the file can't be opened, right-click it, choose **Properties** and tick **Unblock**.
- **Android:** allow installing from this source. Remove version 0.0.1 first, because it was signed with another key.

More cases are in the [guide](./docs/GUIDE.md#first-launch-warnings).

## Quick start

**In the app**

1. **Files:** drop in your files, a folder or a `.zip`, or press **Try an example**.
2. **Details:** set the name, package ID, version and icon.
3. **Signing:** nothing to do at first. A key is made with your first Android build; keep a backup.
4. **Build:** pick a platform, or build for all of them.

**From this repository** (needs [Node.js](https://nodejs.org) 20 or newer, no `npm install`)

```bash
git clone https://github.com/A2004-a/universal-app-builder.git
cd universal-app-builder
npm start
```

Then open <http://127.0.0.1:4173>.

**On the command line**

```bash
node scripts/uab.js build ./my-site --name "My App" --id com.me.app
node scripts/uab.js build ./my-site --targets macos:dmg,windows:exe --icon icon.png
```

The files go to `dist/`. Run `node scripts/uab.js` to see every option.

> **Using React, Vue or another framework?** Run its build (`npm run build`), then give the command line the project folder: it finds the finished pages by itself. In the app, add the output folder, often `dist` or `build`.

## Use it with an AI assistant

The built-in MCP server lets Claude Code, Claude Desktop, Cursor and other assistants do everything you can: write an app, preview it, build it for every platform, and use the real window while you watch.

```bash
claude mcp add --scope user universal-app-builder -- node "$PWD/scripts/mcp-server.js"
```

Then ask, for example: *"Make a tip calculator app and build it for Mac and Android."*

It has 33 tools. Assistants can only reach folders you allow, questions in the app are answered "no" unless confirmed, and private signing keys are blanked out. Setup for other assistants and the full list: [docs/MCP.md](./docs/MCP.md).

## Screenshots

| Files | Details |
| --- | --- |
| ![Files step](./public/screenshots/files.png) | ![Details step](./public/screenshots/details.png) |
| **Studio: several platforms at once** | **On a phone** |
| ![Studio](./public/screenshots/studio.png) | <img src="./public/screenshots/phone.png" alt="The Build step on a phone" width="260"> |

## Limits

- **No Apple notarization or Windows code signing.** Both need your own paid certificate.
- **Windows and Linux apps open in an installed browser.** Only the Mac app has its own native window.
- **Your web files must be ready to run.** The builder does not run `npm install` or a framework build.
- **Tested on real systems:** the Mac app. The Windows, Linux, Android and iPhone packages are checked by software here, not on real devices.

## For developers

| Folder | What is in it |
| --- | --- |
| `src/` | The app: `core/` (window and build engine), `platforms/` (one packager each), `components/`, `features/`, `styles/` |
| `native/macos/` | The small Swift program inside every Mac app |
| `scripts/` | `uab.js` (command line), `mcp-server.js` (AI assistants), release and check scripts |
| `tests/` | Unit, package, security, browser and MCP tests |

```bash
npm test                 # units, security, packages and the MCP server
npm run test:mcp         # every MCP tool, in a hidden browser and the hidden Mac app
npm run test:browser     # every feature through its real buttons (needs Playwright)
npm run validate         # structure and links between files
npm run build:packages   # this builder, for every platform, into releases/
npm run verify:packages  # opens and checks those files
```

The app has no dependencies, and new ones are not accepted lightly. Architecture rules and how to add a platform are in the [guide](./docs/GUIDE.md#development-guide).

## Documentation

- [Guide](./docs/GUIDE.md): every platform in detail, security, troubleshooting, release checklist
- [AI assistants (MCP)](./docs/MCP.md): setup, tools and safety
- [Audit](./docs/AUDIT.md): what was weak, what was fixed, what is next, and how it compares with other builders
- [Changelog](./CHANGELOG.md)
- [Project history](./docs/HISTORY.md): older audits and migration notes

## License

[MIT](./LICENSE)
