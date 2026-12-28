<p align="center">
  <img src="./public/icons/generated/icon-192.png" alt="" width="96">
</p>

<h1 align="center">Universal App Builder</h1>

<p align="center">
  <b>Turn a folder of web files into real apps for Mac, Windows, Android, Linux, iPhone and the web.</b><br>
  Free and open source. No account, no SDKs, no upload: it all happens on your computer.
</p>

<p align="center">
  <a href="https://github.com/A2004-a/universal-app-builder/actions/workflows/ci-and-release.yml"><img src="https://github.com/A2004-a/universal-app-builder/actions/workflows/ci-and-release.yml/badge.svg?branch=main" alt="Test status"></a>
  <a href="https://github.com/A2004-a/universal-app-builder/releases/latest"><img src="https://img.shields.io/github/v/release/A2004-a/universal-app-builder?color=1c5fd0" alt="Latest release"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f172a" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#your-first-app-in-two-minutes">First app</a> ·
  <a href="#use-it-with-an-ai-assistant">AI assistants</a> ·
  <a href="#is-it-right-for-you">Is it right for you?</a> ·
  <a href="./docs/GUIDE.md">Guide</a> ·
  <a href="./CHANGELOG.md">What's new</a>
</p>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="./public/screenshots/build-light.png">
  <img src="./public/screenshots/build-dark.png" alt="The Build step, with one card for each platform">
</picture>

- **Every platform from one computer.** You can make the Mac app on Windows and the Windows app on a Mac.
- **Small files.** A one-page app is about 0.1 MB for Windows, 0.3 MB for Android and up to 2.6 MB for Mac.
- **Checked results.** Every file is opened and checked after it is made: contents, checksum and, where there is one, the signature.
- **Three ways to use it.** An app with buttons, a command line, and a server for AI assistants.

## Download

Version 0.1.3. All files and their checksums are on the [release page](https://github.com/A2004-a/universal-app-builder/releases/tag/v0.1.3).

| | Download | Size |
| --- | --- | ---: |
| **Mac** | [`.dmg`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.3/universal-app-builder-v0.1.3-macos.dmg) | 3.7 MB |
| **Windows** | [`.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.3/universal-app-builder-v0.1.3-win-x64.zip) or [`.exe`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.3/universal-app-builder-v0.1.3-win-x64.exe) | 1.2 or 2.7 MB |
| **Android** | [`.apk`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.3/universal-app-builder-v0.1.3.apk) | 1.5 MB |
| **Linux** | [`.deb`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.3/universal-app-builder-v0.1.3-linux.deb) or [`.tar.gz`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.3/universal-app-builder-v0.1.3-linux.tar.gz) | 1.6 or 1.3 MB |
| **Your own site** | [PWA `.zip`](https://github.com/A2004-a/universal-app-builder/releases/download/v0.1.3/universal-app-builder-v0.1.3-pwa.zip) | 1.4 MB |

**The first start shows a warning**, because the apps are not registered with Apple or Microsoft:

| | What to do |
| --- | --- |
| **Mac** | Open the app once, then choose **System Settings → Privacy & Security → Open Anyway** |
| **Windows** | Choose **More info → Run anyway**. If the file can't be opened, right-click it, choose **Properties** and tick **Unblock** |
| **Android** | Allow installing apps from this source |

Something else? See [first-launch warnings](./docs/GUIDE.md#first-launch-warnings) and [troubleshooting](./docs/GUIDE.md#troubleshooting).

## Your first app in two minutes

**With buttons**

1. **Files:** drop in your files, a folder or a `.zip`. Nothing at hand? Press **Try an example**.
2. **Details:** set the name, package ID, version and icon.
3. **Signing:** nothing to do yet. Your first Android build makes a signing key.
4. **Build:** pick a platform, or press **Build for every platform**.

**On the command line** (needs [Node.js](https://nodejs.org) 20 or newer, no `npm install`)

```bash
git clone https://github.com/A2004-a/universal-app-builder.git
cd universal-app-builder
```

Save this page as `tip/index.html`:

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Tip Calculator</title>
<h1>Tip Calculator</h1>
<label>Bill <input id="bill" type="number" value="50"></label>
<p>With 15% tip: <b id="sum">57.50</b></p>
<script>
  bill.oninput = () => { sum.textContent = (bill.value * 1.15).toFixed(2); };
</script>
```

Then build it:

```bash
node scripts/uab.js build ./tip --id com.me.tip
```

A few seconds later `dist/` holds 11 files, ready to share:

```text
tip-calculator-v1.0.0.apk              335.3 KB  signature v2 checked
tip-calculator-v1.0.0-win-x64.exe      117.3 KB  checksum and contents checked; not code-signed
tip-calculator-v1.0.0-macos.dmg         2.59 MB  native, Apple Silicon + Intel, ad-hoc signed; disk image checked
tip-calculator-v1.0.0-linux.deb        448.5 KB  Debian, Ubuntu, Mint; opens in Chrome, Chromium, Edge or Brave
…
```

Useful options, which you can also keep in a `uab.json` file inside your folder:

```bash
node scripts/uab.js build ./my-site --targets macos:dmg,windows:exe   # only these
node scripts/uab.js build ./my-site --name "My App" --icon icon.png --version 1.2.0
node scripts/uab.js                                                   # every option
```

> **React, Vue or another framework?** Run its own build first (`npm run build`), then give the command line your project folder: it finds the finished pages. In the app, add the output folder, often `dist` or `build`.

> **Publishing on Android?** Back up your signing key. Without the same key you cannot update your app. The app exports it in **Signing**; the command line keeps one per app in `~/.universal-app-builder/keys`.

To run the app with buttons from this folder, use `npm start` and open <http://127.0.0.1:4173>.

## What it makes

| Platform | Files | Good to know |
| --- | --- | --- |
| **Mac** | `.dmg`, `.app` | Native app for Apple Silicon and Intel, macOS 12 or newer |
| **Windows** | `.exe`, share `.zip`, `.msix` | One file, nothing to install. Uses Edge or Chrome, which must be on the computer |
| **Android** | `.apk`, `.aab` | Signed, ready for a phone or Google Play. No Android SDK needed |
| **Linux** | `.deb`, `.tar.gz` | Needs Chrome, Chromium, Edge or Brave on the computer |
| **iPhone, iPad** | Xcode project, Home Screen app | Open it on a Mac, choose your team, press Run. Apple requires a developer account for the App Store |
| **Web** | PWA `.zip` | Installable and works offline once it is on an HTTPS site |

## Use it with an AI assistant

With the built-in MCP server, Claude Code, Claude Desktop, Cursor and other assistants can do the whole job: write an app, preview it, build it for every platform, and use the real window while you watch.

In the cloned folder, run this once for Claude Code:

```bash
claude mcp add --scope user universal-app-builder -- node "$PWD/scripts/mcp-server.js"
```

Then ask for what you want:

> Make a tip calculator app and build it for Mac and Android.

> Check my-site for problems, fix them, set the version to 2.0 and build a .dmg.

**You stay in control.** Assistants only reach folders you allow, a question in the app is answered "no" unless the assistant is told to confirm it, deleted files go to a trash folder, and private signing keys are never shown.

Setup for other assistants and all 33 tools: [docs/MCP.md](./docs/MCP.md).

## Screenshots

| Files | Details |
| --- | --- |
| ![Files step with a loaded project](./public/screenshots/files.png) | ![Details step with name, package ID and version](./public/screenshots/details.png) |
| **Studio: several platforms at once** | **On a phone** |
| ![Studio with platform cards and the build log](./public/screenshots/studio.png) | <img src="./public/screenshots/phone.png" alt="The Build step on a phone" width="260"> |

## Is it right for you?

**A good fit:** you have a web page, game, tool or finished web app, and want people to install it.

**Choose something else** when you need:

- **Deep access to the computer**, a tray icon or automatic updates: look at [Tauri](https://tauri.app) or [Electron](https://www.electronjs.org).
- **Push messages or in-app purchases:** look at [Capacitor](https://capacitorjs.com).

**Limits to know about**

- **No Apple notarization or Windows code signing.** Both need your own paid certificate, so people see a warning on the first start.
- **Windows and Linux apps open in an installed browser.** Only the Mac app has its own native window.
- **iPhone apps need a Mac with Xcode** to finish them, and an Apple developer account for the App Store.
- **Only the Mac app is tested on a real computer.** The other packages are checked by software, not yet on real devices. [Tell us](https://github.com/A2004-a/universal-app-builder/issues) how it went on yours.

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
