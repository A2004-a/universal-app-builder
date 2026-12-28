# Use Universal App Builder from an AI assistant

The MCP server gives an assistant such as Claude Code, Claude Desktop or Cursor the whole builder: it can write an app, check it, look at it running, build it for every platform, and use every button and setting in the window while you watch.

It needs Node 20 or newer and nothing else. It talks to the assistant through its own pipe and stops when the assistant stops.

## Set it up

**Claude Code, in this folder:** `.mcp.json` is already here. Start Claude Code and approve `universal-app-builder`.

**Claude Code, everywhere:**

```bash
claude mcp add --scope user universal-app-builder -- node "/full/path/to/universal-app-builder/scripts/mcp-server.js"
```

**Claude Desktop, Cursor and others:** add this to their MCP settings.

```json
{
  "mcpServers": {
    "universal-app-builder": {
      "command": "node",
      "args": ["/full/path/to/universal-app-builder/scripts/mcp-server.js", "--root", "/full/path/to/your/projects"]
    }
  }
}
```

| Option | Meaning |
|---|---|
| `--root <folder>` | A folder the assistant may read and change. Repeat it for more. Default: `Universal App Builder` in your home folder, plus the folder the assistant works in |
| `--save-to <folder>` | Where files saved by the app window go |
| `UAB_BROWSER` | The browser to drive. Default: Chrome, Brave, Edge or Chromium |
| `UAB_MAC_APP` | The Mac app to drive. Default: the one in Applications |

Then ask for what you want, for example: *"Make a tip calculator app and build it for Mac and Android"* or *"Open the app builder, load my-site, set the version to 2.0 and build a .dmg"*.

## The tools

Without a window. The usual order is `project_create`, `project_check`, `project_preview`, `project_build`.

| Tool | What it does |
|---|---|
| `builder_info` | Version, allowed folders, targets, templates, which browser and Mac app can be used |
| `project_list`, `project_files` | Find projects and see what would be packed |
| `project_create` | New project from a starter template |
| `file_read`, `file_write`, `file_edit`, `file_move`, `file_delete` | Work on the files; replaced and deleted files are kept in `.uab-trash` |
| `project_settings` | Name, package ID, version, icon, extra folders to `keep` and so on, saved in `uab.json` |
| `project_check` | Missing files, secrets in code, features a platform lacks |
| `project_preview` | Runs the project in a hidden browser: a picture and every error |
| `project_build` | `.dmg` `.app` `.exe` `.zip` `.msix` `.apk` `.aab` `.deb` `.tar.gz` PWA and Xcode kit |
| `package_verify` | Reads every file in a finished package and checks checksums and signature |
| `signing_keys` | Which Android keys exist, never the private part |

In the app window. Start with `app_open`.

| Tool | What it does |
|---|---|
| `app_open`, `app_close`, `app_window` | Open (Mac app or browser, visible or hidden), close, resize, bring to front, reload |
| `app_status`, `app_snapshot`, `app_screenshot` | Where things stand, everything on screen as text, or a picture |
| `app_controls` | Search all of the app's 700 or so controls, also in closed sections |
| `app_go`, `app_click`, `app_set`, `app_press`, `app_wait` | Move between steps, click, fill in, press keys, wait |
| `app_load`, `app_files`, `app_upload` | Put a project in, read or save its files, give files to a chooser |
| `app_projects` | List, switch, start, copy and remove saved projects |
| `app_build` | Press the app's own Build buttons and return the saved files |
| `app_evaluate` | Run JavaScript in the builder's page for anything else |

## Which window it uses

- **The Mac app** (version with this feature, in Applications): your own saved projects and signing key. It will not start next to a copy that is already open.
- **A browser**: a separate profile in `~/.universal-app-builder/mcp-profile`, so your normal browser data is never touched.
- **Private** (`private: true`): starts empty and forgets everything, including a signing key made there.

## What keeps you safe

- File tools stay inside the allowed folders, also through links. Hidden files such as `.env` and `.git` are off limits, and so is the builder's own folder unless you allow it with `--root`.
- When the app asks "are you sure?", the answer is no unless the assistant passes `confirm`, and the question is reported.
- Private signing keys are blanked out of answers, and files that hold one are not shown. `app_evaluate` can run any code in the builder's page, so treat it like giving someone your keyboard there: leave its approval prompt on if you want to see each use.
- No debugging port is opened. The browser and the Mac app are driven through a private pipe. In browser mode the builder's page is served to this computer only.
- Only the builder accepts outside control. The Mac apps you make with it refuse it.
- Links the assistant clicks are reported, not opened, and copied text is returned instead of replacing your clipboard.

macOS marks files saved by the Mac app as downloaded, so `package_verify` checks their disk and signature but does not start them. Packages from `project_build` are started and tested in full.

## Test it

```bash
npm run test:mcp
```

This calls every tool over real JSON-RPC, in a hidden browser and in the hidden Mac app, with throw-away data. The Mac half uses the package in `releases/`, so run `npm run build:packages` first.
