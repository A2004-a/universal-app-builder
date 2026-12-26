# Audit, comparison and improvement list (v0.1.0, 26 December 2026)

Every area was checked by running it, not by reading claims. "Fixed" means the fix has a test or was confirmed with the platform's own tool.

## Score by area

| Area | Before | Now | Why |
| --- | :---: | :---: | --- |
| Mac (.dmg / .app) | 1/10 | 8/10 | The disk image could not be opened; the "app" was a script that needed Chrome. Now a native, signed app. Missing: Apple notarization |
| Command line | 2/10 | 8/10 | Exported a site without its scripts; the release script needed Python and Windows fonts. Now one command builds every platform |
| Build engine (Studio) | 4/10 | 8/10 | Pressed hidden buttons and said "delegated"; Cancel did not stop waiting builds. Now returns real files |
| Offline / updates | 4/10 | 8/10 | Visitors kept old files after an update; the first offline start broke |
| Interface | 6/10 | 8/10 | Android first, other platforms hidden; painted window buttons; Mac shortcuts did not work |
| Tests and CI | 5/10 | 8/10 | 47 tests, but none opened a finished package. Now 64 plus 45 browser checks of every feature, and CI builds and opens all 11 packages |
| AI assistants (MCP) | 3/10 | 9/10 | The old Python server needed Playwright and only knew the single-page version. Now 33 tools with no dependencies, driving the real window, each one tested |
| Linux | 5/10 | 6/10 | Added .deb; still needs a Chromium browser on the computer |
| Windows | 6/10 | 6/10 | The .exe is small and valid, but needs Edge or Chrome; not code-signed |
| Android | 8/10 | 8/10 | Strongest area: real signed APK and AAB without the SDK |
| iPhone / iPad | 5/10 | 5/10 | Xcode kit only; Apple requires a Mac, Xcode and an account |
| Code health | 4/10 | 4/10 | One 858 KB file holds most of the app |

Scores are a judgement by the auditor, not a measurement.

## Problems found, most serious first

### P0: broken for users

| # | Problem | Evidence | Status |
| --- | --- | --- | --- |
| 1 | Every .dmg this project made, including the published v0.0.1, cannot be opened on a Mac | `hdiutil attach`: "unable to recognize as a disk image". One wrong byte (UDIF image variant 1 instead of 2). The project's own checker reported 0 problems | Fixed; the checker now rejects it. **The published v0.0.1 file is still broken until a new release** |
| 2 | The volume inside was damaged | `fsck_hfs`: folder counts missing | Fixed |
| 3 | The Mac "app" was a shell script that opened Chrome | Read and run | Replaced by a native app (`native/macos/Host.swift`) |
| 4 | Finder-style unzip refused the Mac .app zip | `ditto`: "Couldn't read pkzip local header"; alignment padding was not a legal ZIP field | Fixed for every ZIP and APK |
| 5 | The install window ignored its picture, size and icon size | Opened in Finder: plain window. Three colour keys and two records were missing | Fixed and seen in Finder |
| 6 | Cancel did not stop builds waiting in the queue | Test: jobs 1 and 2 both ran after Cancel | Fixed |
| 7 | The release script failed on a Mac | Needed `python`, Pillow and Windows fonts | Rewritten in plain Node |
| 8 | The command-line web export held only index.html | 4 files, no scripts or styles | Fixed |

### P1: wrong or misleading

| # | Problem | Status |
| --- | --- | --- |
| 9 | Alt/Option shortcuts did nothing on a Mac | Fixed |
| 10 | Service worker served old files after an update and missed all scripts | Fixed; the validator checks the list |
| 11 | Studio did not return the files it built | Fixed |
| 12 | Formats were advertised that were never made (MSI, PKG, AppImage, RPM …) | Removed from the lists |
| 13 | Environment check reported `codesign` and `python` missing when installed | Fixed |
| 14 | Mac, Windows and Linux builds were hidden in a collapsed section | Fixed: six platform cards at the top of Build |
| 14a | "Agent kit" failed with an error, and the agent server needed a file (`html-to-apk.html`) that no longer existed | Fixed: the app makes that file and puts it in the kit |
| 14b | The agent server did not start on the Python that comes with macOS (3.9) | Fixed |
| 14c | After switching away and back, the screen could stay out of date and timers took up to 10 seconds to restart | Fixed |
| 14d | Cookies did nothing in the live preview in Safari and the Mac app | Fixed |
| 14e | The built-in self-test reported a failure for the new .dmg window layout | The check was out of date; corrected |

### Interface

| Area | Before | Now |
| --- | --- | --- |
| Finding your way | No steps, no next action | Four numbered steps with done marks, Next and Back |
| Your own app | Never shown | Side panel with its icon, live preview and a checklist that links to each item |
| Settings | Only under "All Views", missing on phones | Own page on every screen size |
| Buttons | Walls of equal full-width buttons | Natural width, one solid button per page |
| Phone | Build bar covered content; no theme or guide | Bottom bar with five tabs, Guide in the header, 40 px or larger controls |
| Dialogs | 420 px wide, Close hidden among other buttons | Fit their content, Close at the top |
| Contrast | Not measured | At least 4.5:1 for normal text on every page and main dialog, light and dark |

### AI control (MCP)

| Area | Before | Now |
| --- | --- | --- |
| Install | Python, `pip install playwright` and a browser download | Node only |
| Reach | Android buttons of the old single page | All controls, all 12 build formats, plus projects, files, preview and package checks without a window |
| Mac app | Could not be driven | Driven through a private pipe; apps made with the builder refuse it |
| Safety | Any path; dialogs answered per call | Allowed folders only, questions get "no" unless confirmed, private keys blanked out |

Found while testing it: "Restoring your saved files…" stayed on screen when files were added during start-up. Fixed.

### P2: next, in this order

| # | Improvement | Needs |
| --- | --- | --- |
| 15 | Publish v0.1.0 so the broken .dmg is replaced | Owner's decision |
| 16 | Apple Developer ID signing and notarization | Paid Apple Developer account |
| 17 | Native Windows window (WebView2), like the Mac one | Windows machine to build and test |
| 18 | Native Linux window (WebKitGTK) | Linux machine to build and test |
| 19 | Built-in updates for finished apps | A signed update feed |
| 20 | Split `app-controller.js` | – (browser tests now exist) |
| 21 | A real code editor with colours and line numbers | – |
| 22 | Build history "Retry" after a reload | – |

## Compared with other app builders

| | This project | Tauri | Electron | Pake | PWABuilder | Median / WebViewGold |
| --- | --- | --- | --- | --- | --- | --- |
| Install needed | None, runs in a browser | Rust and Node | Node | Node, pnpm, Rust | None (website) | Account / paid template |
| Works offline | Yes | After setup | After setup | After setup | No | No |
| Starts from | Files, folder or ZIP | Project | Project | Web address | Published web address | Web address |
| Mac app | Native, from any computer | Native | Bundled Chromium | Native | Unclear | Not listed |
| Windows | Yes, uses installed Edge/Chrome | Native | Bundled Chromium | Native | MSIX | Not listed |
| Linux | .deb, .tar.gz | Yes | Yes | Yes | Not listed | Not listed |
| Android | Signed APK and AAB | Yes | No | No | Yes | Yes |
| iPhone | Xcode kit | Yes | No | No | Xcode project | Yes |
| Small app size | 0.5 MB .dmg (example app) | about 3 to 9 MB | about 85 to 244 MB | under 10 MB | small | varies |
| Notarization, auto-update | No | Yes | Yes | Partly | Stores do it | Stores do it |
| Price | Free, MIT | Free | Free | Free | Free | Paid plans |

**Ahead:** nothing to install, works offline, builds for every platform from any computer, very small files.
**Behind:** notarization, automatic updates, native windows on Windows and Linux, device features (push, purchases), plugins.

Cells about other tools come from public pages read in December 2026, plus general knowledge of the tools; they were not tested here. Size figures vary by source:
[tech-insider](https://tech-insider.org/tauri-vs-electron-2026/),
[HackerNoon](https://hackernoon.com/six-months-with-tauri-the-benefits-and-the-bill),
[Better Stack on Pake](https://betterstack.com/community/guides/tools/pake-explained/),
[Pake README](https://raw.githubusercontent.com/tw93/Pake/V3.18.0/README.md),
[PWABuilder macOS request](https://github.com/pwa-builder/pwabuilder/issues/5933),
[Median on Capterra](https://www.capterra.co.uk/software/1058703/median).
