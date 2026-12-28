// Universal App Builder — native macOS host.
//
// A small AppKit + WKWebView program that shows a packaged web app in a real Mac window. It is compiled
// once (scripts/build-mac-host.js), embedded in the builder, and copied into every .app the builder makes,
// so generated apps need no Chrome, Python or local server.
//
// It reads Contents/Resources/app.json for its settings and serves Contents/Resources/app/ through the
// private origin app://localhost, which gives pages a stable origin for localStorage and IndexedDB.

import AppKit
import UniformTypeIdentifiers
import WebKit

let scheme = "app"
let hostName = "localhost"

struct Config {
    var name = "App"
    var entry = "index.html"
    var width: CGFloat = 1100
    var height: CGFloat = 750
    var background: NSColor? = nil
    var fullscreen = false
    var overlayTitlebar = false   // page draws its own header under the window buttons
    var saveToDownloads = false   // save files straight to Downloads instead of asking each time
    var inspectable = false
    var control = false           // may be driven by the program that started it (only the builder itself sets this)

    static func load() -> Config {
        var c = Config()
        let info = Bundle.main.infoDictionary
        c.name = info?["CFBundleDisplayName"] as? String ?? info?["CFBundleName"] as? String ?? c.name
        guard let url = Bundle.main.url(forResource: "app", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return c }
        if let v = j["entry"] as? String, !v.isEmpty { c.entry = v }
        if let v = j["width"] as? NSNumber { c.width = min(7680, max(320, CGFloat(truncating: v))) }
        if let v = j["height"] as? NSNumber { c.height = min(4320, max(240, CGFloat(truncating: v))) }
        if let v = j["background"] as? String { c.background = NSColor(hex: v) }
        c.fullscreen = j["fullscreen"] as? Bool ?? false
        c.overlayTitlebar = j["titlebar"] as? String == "overlay"
        c.saveToDownloads = j["downloads"] as? String == "folder"
        c.inspectable = j["inspectable"] as? Bool ?? false
        c.control = j["control"] as? Bool ?? false
        return c
    }

    var startURL: URL {
        var u = URLComponents()
        u.scheme = scheme; u.host = hostName; u.path = "/" + entry
        return u.url!
    }
}

extension NSColor {
    convenience init?(hex: String) {
        let t = hex.trimmingCharacters(in: CharacterSet(charactersIn: "# "))
        guard t.count == 6, let v = UInt32(t, radix: 16) else { return nil }
        self.init(srgbRed: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
}

// MARK: - Serving the packaged files

final class FileServer: NSObject, WKURLSchemeHandler {
    let root: URL
    let entry: String
    private var live = Set<ObjectIdentifier>()

    init(root: URL, entry: String) {
        self.root = root.resolvingSymlinksInPath().standardizedFileURL
        self.entry = entry
    }

    // WebKit is strict about module scripts and WebAssembly, so the types that matter are fixed here.
    static let types: [String: String] = [
        "html": "text/html", "htm": "text/html", "js": "text/javascript", "mjs": "text/javascript", "cjs": "text/javascript",
        "css": "text/css", "json": "application/json", "map": "application/json", "webmanifest": "application/manifest+json",
        "wasm": "application/wasm", "svg": "image/svg+xml", "webp": "image/webp", "avif": "image/avif", "ico": "image/x-icon",
        "woff": "font/woff", "woff2": "font/woff2", "ttf": "font/ttf", "otf": "font/otf", "glb": "model/gltf-binary",
        "gltf": "model/gltf+json", "wgsl": "text/plain", "txt": "text/plain", "md": "text/plain", "webm": "video/webm",
    ]

    static func mime(_ ext: String) -> String {
        let e = ext.lowercased()
        let t = types[e] ?? UTType(filenameExtension: e)?.preferredMIMEType ?? "application/octet-stream"
        return t.hasPrefix("text/") || t == "application/json" || t == "application/manifest+json" ? t + "; charset=utf-8" : t
    }

    private func file(for url: URL) -> URL? {
        let rel = url.path.split(separator: "/").joined(separator: "/")
        let f = root.appendingPathComponent(rel.isEmpty ? entry : rel).resolvingSymlinksInPath().standardizedFileURL
        guard f.path == root.path || f.path.hasPrefix(root.path + "/") else { return nil }
        var dir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: f.path, isDirectory: &dir) else {
            // A single-page app that was reloaded on a client-side route: show its start page.
            return f.pathExtension.isEmpty ? root.appendingPathComponent(entry) : nil
        }
        return dir.boolValue ? f.appendingPathComponent("index.html") : f
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var status = 200
        var head = ["Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes"]
        var body = Data()
        if url.host == hostName, let f = file(for: url), let d = try? Data(contentsOf: f, options: .mappedIfSafe) {
            head["Content-Type"] = Self.mime(f.pathExtension)
            body = d
            if let r = task.request.value(forHTTPHeaderField: "Range"), let want = Self.range(r, d.count) {
                if want.isEmpty { status = 416; body = Data(); head["Content-Range"] = "bytes */\(d.count)" }
                else { status = 206; body = d.subdata(in: want); head["Content-Range"] = "bytes \(want.lowerBound)-\(want.upperBound - 1)/\(d.count)" }
            }
        } else {
            status = 404; head["Content-Type"] = "text/plain; charset=utf-8"; body = Data("Not found".utf8)
        }
        head["Content-Length"] = String(body.count)
        guard let res = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: head) else { return }
        let id = ObjectIdentifier(task as AnyObject)
        live.insert(id)
        task.didReceive(res)
        if live.contains(id) { task.didReceive(body) }
        if live.contains(id) { task.didFinish() }
        live.remove(id)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { live.remove(ObjectIdentifier(task as AnyObject)) }

    /// nil: not a range this server understands (send the whole file). Empty: the range is outside the file.
    static func range(_ header: String, _ size: Int) -> Range<Int>? {
        guard header.hasPrefix("bytes="), !header.contains(",") else { return nil }
        let p = header.dropFirst(6).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard p.count == 2 else { return nil }
        if p[0].isEmpty { guard let n = Int(p[1]) else { return nil }; return max(0, size - n)..<size }
        guard let a = Int(p[0]) else { return nil }
        let b = min(size - 1, Int(p[1]) ?? size - 1)
        return a <= b ? a..<(b + 1) : 0..<0
    }
}

// MARK: - One window

final class Browser: NSObject, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    let config: Config
    let window: NSWindow
    let web: WKWebView
    unowned let app: AppDelegate
    private var watching: [NSKeyValueObservation] = []
    private var targets: [ObjectIdentifier: URL] = [:]
    var saved: [URL] = []

    init(app: AppDelegate, config: Config, web configuration: WKWebViewConfiguration, main: Bool, features: WKWindowFeatures? = nil) {
        self.app = app
        self.config = config
        let size = main ? NSSize(width: config.width, height: config.height)
            : NSSize(width: CGFloat(truncating: features?.width ?? 900), height: CGFloat(truncating: features?.height ?? 640))
        var style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable]
        if main && config.overlayTitlebar { style.insert(.fullSizeContentView) }
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: style, backing: .buffered, defer: false)
        web = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: configuration)
        super.init()
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.allowsMagnification = true
        if #available(macOS 13.3, *) { web.isInspectable = config.inspectable }
        if let bg = config.background { window.backgroundColor = bg; web.underPageBackgroundColor = bg; web.setValue(false, forKey: "drawsBackground") }
        window.title = config.name
        window.contentView = web
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 320, height: 240)
        window.tabbingMode = .disallowed
        window.collectionBehavior.insert(.fullScreenPrimary)
        if main && config.overlayTitlebar { window.titlebarAppearsTransparent = true; window.titleVisibility = .hidden; window.toolbar = NSToolbar(); window.toolbarStyle = .unifiedCompact }
        if let screen = NSScreen.main?.visibleFrame, main { // never open larger than the screen
            window.setContentSize(NSSize(width: min(size.width, screen.width), height: min(size.height, screen.height - 28)))
        }
        window.center()
        if main && app.keepsWindow { window.setFrameAutosaveName("main") }
        watching.append(web.observe(\.title) { [weak self] v, _ in
            guard let self else { return }
            let t = v.title ?? ""
            self.window.title = t.isEmpty ? self.config.name : t
        })
    }

    func show() { window.makeKeyAndOrderFront(nil); window.makeFirstResponder(web) }
    func windowWillClose(_ n: Notification) { app.closed(self) }
    func windowDidEnterFullScreen(_ n: Notification) { flag("fullscreen", true) }
    func windowDidExitFullScreen(_ n: Notification) { flag("fullscreen", false) }
    private func flag(_ name: String, _ on: Bool) { web.evaluateJavaScript("document.documentElement.toggleAttribute('data-host-\(name)',\(on))") }

    // MARK: messages from the packaged page (never from a website it links to)

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == scheme || m.body as? String == "print", let cmd = m.body as? String else { return }
        switch cmd {
        case "drag": if let e = NSApp.currentEvent, e.type == .leftMouseDown || e.type == .leftMouseDragged { window.performDrag(with: e) }
        case "zoom": window.performZoom(nil)
        case "print": printPage(nil)
        case "reveal": let f = saved.filter { FileManager.default.fileExists(atPath: $0.path) }; if !f.isEmpty { NSWorkspace.shared.activateFileViewerSelecting(f) }
        default: break
        }
    }

    @objc func printPage(_ sender: Any?) {
        let info = NSPrintInfo.shared
        info.horizontalPagination = .fit
        let op = web.printOperation(with: info)
        op.view?.frame = web.bounds
        op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    // MARK: navigation

    private static func site(_ host: String?) -> String { (host ?? "").lowercased().split(separator: ".").suffix(2).joined(separator: ".") }

    func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = a.request.url, let s = url.scheme?.lowercased() else { return done(.cancel) }
        if a.shouldPerformDownload { return done(.download) }
        switch s {
        case scheme, "about", "blob", "data": return done(.allow)
        case "http", "https":
            guard a.targetFrame?.isMainFrame ?? true else { return done(.allow) } // embedded frames load normally
            // A clicked link that leaves the app opens in the default browser. Redirects, forms and scripts stay, so sign-in works.
            let here = v.url
            if a.navigationType == .linkActivated, here?.scheme == scheme || Self.site(here?.host) != Self.site(url.host) {
                app.openOutside(url); return done(.cancel)
            }
            return done(.allow)
        case "file", "javascript": return done(.cancel)
        default:
            if a.navigationType == .linkActivated { app.openOutside(url) } // mailto:, tel:, facetime:…
            return done(.cancel)
        }
    }

    func webView(_ v: WKWebView, decidePolicyFor r: WKNavigationResponse, decisionHandler done: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (r.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        done(!r.canShowMIMEType || disposition.lowercased().hasPrefix("attachment") ? .download : .allow)
    }

    func webView(_ v: WKWebView, didFinish n: WKNavigation!) { app.selfTest?.loaded(self); if app.windows.first === self { app.control?.send(["event": "loaded"]) } }
    func webView(_ v: WKWebView, didFail n: WKNavigation!, withError e: Error) { failed(e) }
    func webView(_ v: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { failed(e) }
    func webViewWebContentProcessDidTerminate(_ v: WKWebView) { v.reload() }

    private func failed(_ error: Error) {
        let e = error as NSError
        if e.code == NSURLErrorCancelled || (e.domain == "WebKitErrorDomain" && e.code == 102) { return } // replaced by another load, or became a download
        app.selfTest?.failed(e.localizedDescription)
        app.control?.send(["event": "failed", "error": e.localizedDescription])
        let a = NSAlert()
        a.messageText = "This page could not be opened"
        a.informativeText = e.localizedDescription
        a.addButton(withTitle: "Try Again"); a.addButton(withTitle: "Cancel")
        let retry = (e.userInfo[NSURLErrorFailingURLErrorKey] as? URL) ?? config.startURL
        a.beginSheetModal(for: window) { [weak self] r in if r == .alertFirstButtonReturn { self?.web.load(URLRequest(url: retry)) } }
    }

    // MARK: windows, dialogs, files

    func webView(_ v: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, let s = u.scheme?.lowercased(), !["about", "blob", "data", scheme, "", "file", "javascript"].contains(s) { app.openOutside(u); return nil }
        let b = Browser(app: app, config: config, web: c, main: false, features: f)
        app.windows.append(b); b.show()
        return b.web
    }
    func webViewDidClose(_ v: WKWebView) { window.close() }

    private func panel(_ text: String, cancel: Bool) -> NSAlert {
        let a = NSAlert(); a.messageText = config.name; a.informativeText = text
        a.addButton(withTitle: "OK"); if cancel { a.addButton(withTitle: "Cancel") }
        return a
    }
    func webView(_ v: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        if app.control?.answer("alert", m) != nil { return done() }
        panel(m, cancel: false).beginSheetModal(for: window) { _ in done() }
    }
    func webView(_ v: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        if let yes = app.control?.answer("confirm", m) { return done(yes) }
        panel(m, cancel: true).beginSheetModal(for: window) { done($0 == .alertFirstButtonReturn) }
    }
    func webView(_ v: WKWebView, runJavaScriptTextInputPanelWithPrompt m: String, defaultText t: String?, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        if let yes = app.control?.answer("prompt", m) { return done(yes ? t ?? "" : nil) }
        let a = panel(m, cancel: true), field = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
        field.stringValue = t ?? ""; a.accessoryView = field; a.window.initialFirstResponder = field
        a.beginSheetModal(for: window) { done($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }
    func webView(_ v: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping ([URL]?) -> Void) {
        if app.control?.busy == true { app.control?.send(["event": "chooser"]); return done(nil) } // files are handed over by the page script instead
        let o = NSOpenPanel()
        o.allowsMultipleSelection = p.allowsMultipleSelection
        o.canChooseDirectories = p.allowsDirectories
        o.canChooseFiles = !p.allowsDirectories
        o.beginSheetModal(for: window) { done($0 == .OK ? o.urls : nil) }
    }
    func webView(_ v: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler done: @escaping (WKPermissionDecision) -> Void) {
        done(o.protocol == scheme ? .grant : .prompt) // the packaged app itself is covered by the macOS camera and microphone prompt
    }

    // MARK: downloads

    func webView(_ v: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ v: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }

    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String, completionHandler done: @escaping (URL?) -> Void) {
        let folder = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        let id = ObjectIdentifier(d)
        if config.saveToDownloads || app.selfTest != nil || app.control != nil, let folder = app.selfTest?.folder ?? app.control?.folder ?? folder {
            let u = Self.free(folder.appendingPathComponent(name)); targets[id] = u
            app.control?.send(["event": "saving", "path": u.path])
            return done(u)
        }
        let p = NSSavePanel(); p.nameFieldStringValue = name; p.directoryURL = folder; p.canCreateDirectories = true
        p.beginSheetModal(for: window) { [weak self] r in
            guard r == .OK, let u = p.url else { return done(nil) }
            try? FileManager.default.removeItem(at: u) // the panel already asked about replacing it, and WebKit will not overwrite
            self?.targets[id] = u; done(u)
        }
    }
    func downloadDidFinish(_ d: WKDownload) {
        guard let u = targets.removeValue(forKey: ObjectIdentifier(d)) else { return }
        saved.append(u); if saved.count > 20 { saved.removeFirst() }
        app.control?.send(["event": "saved", "path": u.path])
        DistributedNotificationCenter.default().post(name: NSNotification.Name("com.apple.DownloadFileFinished"), object: u.resolvingSymlinksInPath().path) // bounces Downloads in the Dock
        guard web.url?.scheme == scheme, let j = try? JSONSerialization.data(withJSONObject: ["name": u.lastPathComponent]), let t = String(data: j, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.dispatchEvent(new CustomEvent('host:saved',{detail:\(t)}))")
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) {
        guard let u = targets.removeValue(forKey: ObjectIdentifier(d)) else { return } // cancelled in the save panel
        if let c = app.control { return c.send(["event": "saveFailed", "path": u.path, "error": e.localizedDescription]) }
        let a = NSAlert(); a.messageText = "The file was not saved"; a.informativeText = e.localizedDescription; a.beginSheetModal(for: window)
    }
    static func free(_ u: URL) -> URL { // "name.zip", "name 2.zip", "name 3.zip"…
        var out = u, n = 2; let ext = u.pathExtension, base = u.deletingPathExtension().lastPathComponent
        while FileManager.default.fileExists(atPath: out.path) { out = u.deletingLastPathComponent().appendingPathComponent(base + " \(n)" + (ext.isEmpty ? "" : "." + ext)); n += 1 }
        return out
    }
}

// MARK: - Self-test (launcher --selftest [folder]): loads the start page without showing a window, prints what happened, quits

final class SelfTest {
    let folder: URL?
    private var ended = false
    init(folder: String?) {
        self.folder = folder.map { URL(fileURLWithPath: $0, isDirectory: true) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 45) { self.end(["ok": false, "error": "timed out"]) }
    }
    func failed(_ m: String) { end(["ok": false, "error": m]) }
    func loaded(_ b: Browser) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.poll(b) } }
    private func poll(_ b: Browser) { // a page may set window.__selftest = 'pending' and later replace it with its result
        let js = "JSON.stringify({title:document.title,url:location.href,secure:isSecureContext,subtle:!!(window.crypto&&crypto.subtle),text:(document.body?document.body.innerText:'').trim().length,result:window.__selftest===undefined?null:window.__selftest,errors:window.__hostErrors||[]})"
        b.web.evaluateJavaScript(js) { v, e in
            guard let t = v as? String, var j = (try? JSONSerialization.jsonObject(with: Data(t.utf8))) as? [String: Any] else { return self.end(["ok": false, "error": e?.localizedDescription ?? "no answer from the page"]) }
            if j["result"] as? String == "pending" { return DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.poll(b) } }
            j["ok"] = (j["errors"] as? [Any])?.isEmpty ?? true
            j["saved"] = b.saved.map(\.path)
            self.end(j)
        }
    }
    private func end(_ j: [String: Any]) {
        if ended { return }; ended = true
        if let d = try? JSONSerialization.data(withJSONObject: j, options: [.sortedKeys, .withoutEscapingSlashes]) { FileHandle.standardOutput.write(d + Data("\n".utf8)) }
        exit(j["ok"] as? Bool == true ? 0 : 1)
    }
}

// MARK: - Control (launcher --control): the program that started the app drives it through its own pipe
//
// One JSON object per line. Nothing listens on the network, no other program can join, and the app quits when the
// pipe closes. Only an app whose sealed app.json says "control": true accepts it; the builder never sets that for the apps it makes.

final class Control {
    unowned let app: AppDelegate
    var folder: URL?
    var hidden = false
    var isPrivate = false
    var initScript: String?
    var busy = false          // a command from the pipe is running, so its dialogs are answered here and not on screen
    private var accept = false
    private let out = DispatchQueue(label: "control.out")

    init(_ app: AppDelegate) {
        self.app = app
        guard app.config.control else { send(["event": "refused", "error": "This app does not allow outside control."]); out.sync {}; exit(2) }
        Thread.detachNewThread { [weak self] in
            while let line = readLine(strippingNewline: true) { DispatchQueue.main.async { self?.run(line) } }
            DispatchQueue.main.async { exit(0) } // the controlling program is gone
        }
        let me = ProcessInfo.processInfo.processIdentifier
        let others = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "").filter { $0.processIdentifier != me }.count
        send(["event": "ready", "others": others, "version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""])
    }

    func send(_ j: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: j, options: [.withoutEscapingSlashes]) else { return }
        out.async { try? FileHandle.standardOutput.write(contentsOf: d + Data("\n".utf8)) }
    }

    /// nil: nobody is driving right now and the window is visible, so the person answers on screen.
    func answer(_ kind: String, _ text: String) -> Bool? {
        guard busy || hidden else { return nil }
        send(["event": "dialog", "kind": kind, "message": text, "accepted": kind == "alert" || accept])
        return kind == "alert" || accept
    }

    private func run(_ line: String) {
        guard let j = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any], let cmd = j["cmd"] as? String else { return }
        let id = j["id"] ?? 0
        let ok: ([String: Any]) -> Void = { self.send(["id": id, "ok": true].merging($0) { a, _ in a }) }
        let no: (String) -> Void = { self.send(["id": id, "ok": false, "error": $0]) }
        if cmd == "open" {
            guard app.windows.isEmpty else { return no("The window is already open.") }
            folder = (j["folder"] as? String).map { URL(fileURLWithPath: $0, isDirectory: true) }
            hidden = j["hidden"] as? Bool ?? false; isPrivate = j["private"] as? Bool ?? false; initScript = j["init"] as? String
            if !hidden { NSApp.setActivationPolicy(.regular) }
            app.openMain()
            if !hidden { NSApp.activate(ignoringOtherApps: true) }
            return ok([:])
        }
        guard let b = app.windows.first else { return no("The window is not open.") }
        switch cmd {
        case "eval":
            b.web.callAsyncJavaScript(j["code"] as? String ?? "", arguments: [:], in: nil, in: .page) { r in
                switch r {
                case .success(let v): ok(["value": v as? String ?? NSNull()])
                case .failure(let e): no((e as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? e.localizedDescription)
                }
            }
        case "mode": busy = j["busy"] as? Bool ?? false; accept = j["accept"] as? Bool ?? false; ok([:])
        case "folder": folder = (j["path"] as? String).map { URL(fileURLWithPath: $0, isDirectory: true) }; ok([:])
        case "shot":
            let c = WKSnapshotConfiguration(); c.afterScreenUpdates = !hidden
            b.web.takeSnapshot(with: c) { image, e in
                let size = b.web.bounds.size // one picture point per page point, so a position in the picture is a position on the page
                guard let image, let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size.width), pixelsHigh: Int(size.height), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return no(e?.localizedDescription ?? "no picture") }
                NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep); NSGraphicsContext.current?.imageInterpolation = .high
                image.draw(in: NSRect(origin: .zero, size: size)); NSGraphicsContext.restoreGraphicsState()
                guard let png = rep.representation(using: .png, properties: [:]) else { return no("no picture") }
                ok(["png": png.base64EncodedString(), "width": Int(size.width), "height": Int(size.height)])
            }
        case "tap":
            guard let x = j["x"] as? Double, let y = j["y"] as? Double else { return no("x and y are needed") }
            let at = b.web.convert(NSPoint(x: x, y: b.web.isFlipped ? y : Double(b.web.bounds.height) - y), to: nil)
            for (n, t) in [NSEvent.EventType.leftMouseDown, .leftMouseUp].enumerated() {
                guard let e = NSEvent.mouseEvent(with: t, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: b.window.windowNumber, context: nil, eventNumber: n, clickCount: 1, pressure: t == .leftMouseDown ? 1 : 0) else { continue }
                t == .leftMouseDown ? b.web.mouseDown(with: e) : b.web.mouseUp(with: e)
            }
            ok([:])
        case "size":
            guard let w = j["width"] as? Double, let h = j["height"] as? Double else { return no("width and height are needed") }
            b.window.setContentSize(NSSize(width: min(7680, max(320, w)), height: min(4320, max(240, h)))); ok(["width": Double(b.web.bounds.width), "height": Double(b.web.bounds.height)])
        case "front": if !hidden { b.window.deminiaturize(nil); b.show(); NSApp.activate(ignoringOtherApps: true) }; ok([:])
        case "reload": b.web.reload(); ok([:])
        case "quit": ok([:]); out.sync {}; exit(0)
        default: no("Unknown command \(cmd)")
        }
    }
}

// MARK: - Application

final class AppDelegate: NSObject, NSApplicationDelegate {
    let config = Config.load()
    var windows: [Browser] = []
    var selfTest: SelfTest?
    var control: Control?
    /// A test run, or a hidden or private window opened by an assistant, must not change the size the person chose for their own window.
    var keepsWindow: Bool { selfTest == nil && control?.hidden != true && control?.isPrivate != true }
    private var server: FileServer!

    func applicationDidFinishLaunching(_ n: Notification) {
        let args = CommandLine.arguments
        if let i = args.firstIndex(of: "--selftest") { selfTest = SelfTest(folder: args.count > i + 1 ? args[i + 1] : nil) }
        guard let res = Bundle.main.resourceURL else { return }
        server = FileServer(root: res.appendingPathComponent("app", isDirectory: true), entry: config.entry)
        buildMenu()
        if args.contains("--control") { control = Control(self); return } // it opens the window when it is told to
        openMain()
        if selfTest == nil { NSApp.activate(ignoringOtherApps: true) }
    }

    func openOutside(_ url: URL) {
        if control?.busy == true { control?.send(["event": "link", "url": url.absoluteString]) } else { NSWorkspace.shared.open(url) }
    }

    func openMain() {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(server, forURLScheme: scheme)
        c.applicationNameForUserAgent = "Version/18.0 Safari/605.1.15"
        c.mediaTypesRequiringUserActionForPlayback = []
        c.preferences.javaScriptCanOpenWindowsAutomatically = true
        if #available(macOS 12.3, *) { c.preferences.isElementFullscreenEnabled = true }
        if selfTest != nil || control?.isPrivate == true { c.websiteDataStore = .nonPersistent() }
        if control != nil, #available(macOS 14.0, *) { c.preferences.inactiveSchedulingPolicy = .none }
        let boot = """
        (()=>{const send=m=>webkit.messageHandlers.host.postMessage(m);
        window.print=()=>send('print');
        if(location.protocol!=='\(scheme):')return;
        window.__hostErrors=[];addEventListener('error',e=>{if(e.message&&__hostErrors.length<20)__hostErrors.push(e.message+' @'+(e.filename||'').split('/').pop()+':'+e.lineno)});
        addEventListener('unhandledrejection',e=>{if(__hostErrors.length<20)__hostErrors.push('unhandled: '+(e.reason&&e.reason.message||e.reason))});
        window.nativeHost=Object.freeze({platform:'macos',version:1,titlebar:'\(config.overlayTitlebar ? "overlay" : "normal")',reveal:()=>send('reveal')});
        document.documentElement&&document.documentElement.setAttribute('data-native-host','macos');
        const bar=e=>e.button===0&&e.target.closest&&e.target.closest('[data-window-drag]')&&!e.target.closest('button,a,input,select,textarea,label,[role=button],[contenteditable]');
        addEventListener('mousedown',e=>{if(bar(e)){e.preventDefault();send(e.detail===2?'zoom':'drag')}});
        })();
        """
        c.userContentController.addUserScript(WKUserScript(source: boot, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if let js = control?.initScript { c.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        let b = Browser(app: self, config: config, web: c, main: true)
        c.userContentController.add(Relay(b), name: "host")
        windows.append(b)
        let z = UserDefaults.standard.double(forKey: "pageZoom"); if z > 0 { b.web.pageZoom = z }
        b.web.load(URLRequest(url: config.startURL))
        if selfTest != nil || control?.hidden == true { return }
        b.show()
        if config.fullscreen { b.window.toggleFullScreen(nil) }
    }

    func closed(_ b: Browser) { DispatchQueue.main.async { self.windows.removeAll { $0 === b } } }
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ a: NSApplication) -> Bool { true }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows v: Bool) -> Bool { if !v { windows.first?.window.deminiaturize(nil); windows.first?.show() }; return true }

    private var current: Browser? { windows.first { $0.window.isKeyWindow } ?? windows.first }
    @objc func reloadPage(_ s: Any?) { current?.web.reload() }
    @objc func goHome(_ s: Any?) { current?.web.load(URLRequest(url: config.startURL)) }
    @objc func goBack(_ s: Any?) { current?.web.goBack() }
    @objc func goForward(_ s: Any?) { current?.web.goForward() }
    @objc func printCurrent(_ s: Any?) { current?.printPage(s) }
    @objc func zoomIn(_ s: Any?) { zoom((current?.web.pageZoom ?? 1) * 1.1) }
    @objc func zoomOut(_ s: Any?) { zoom((current?.web.pageZoom ?? 1) / 1.1) }
    @objc func zoomReset(_ s: Any?) { zoom(1) }
    private func zoom(_ v: CGFloat) { let z = min(3, max(0.5, v)); current?.web.pageZoom = z; UserDefaults.standard.set(Double(z), forKey: "pageZoom") }

    private func buildMenu() {
        let bar = NSMenu(), name = config.name
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let m = NSMenu(title: title); items.forEach(m.addItem)
            let i = NSMenuItem(); i.submenu = m; bar.addItem(i); return m
        }
        func item(_ t: String, _ a: Selector?, _ k: String = "", _ mods: NSEvent.ModifierFlags = .command, _ target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = mods; i.target = target; return i
        }
        let services = NSMenuItem(title: "Services", action: nil, keyEquivalent: ""); services.submenu = NSMenu(); NSApp.servicesMenu = services.submenu
        _ = menu(name, [
            item("About \(name)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(), services, .separator(),
            item("Hide \(name)", #selector(NSApplication.hide(_:)), "h"), item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(), item("Quit \(name)", #selector(NSApplication.terminate(_:)), "q")])
        _ = menu("File", [item("Close Window", #selector(NSWindow.performClose(_:)), "w"), .separator(), item("Print…", #selector(printCurrent(_:)), "p", .command, self)])
        _ = menu("Edit", [
            item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Paste and Match Style", #selector(NSTextView.pasteAsPlainText(_:)), "v", [.command, .option, .shift]), item("Select All", #selector(NSText.selectAll(_:)), "a")])
        _ = menu("View", [
            item("Reload", #selector(reloadPage(_:)), "r", .command, self), item("Start Page", #selector(goHome(_:)), "h", [.command, .shift], self),
            item("Back", #selector(goBack(_:)), "[", .command, self), item("Forward", #selector(goForward(_:)), "]", .command, self), .separator(),
            item("Actual Size", #selector(zoomReset(_:)), "0", .command, self), item("Zoom In", #selector(zoomIn(_:)), "+", .command, self), item("Zoom Out", #selector(zoomOut(_:)), "-", .command, self), .separator(),
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        NSApp.windowsMenu = menu("Window", [item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Zoom", #selector(NSWindow.performZoom(_:))), .separator(), item("Bring All to Front", #selector(NSApplication.arrangeInFront(_:)))])
        NSApp.mainMenu = bar
    }
}

/// WKUserContentController keeps its handlers alive; this one holds the window weakly so it can close.
final class Relay: NSObject, WKScriptMessageHandler {
    weak var to: Browser?
    init(_ b: Browser) { to = b }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { to?.userContentController(c, didReceive: m) }
}

let application = NSApplication.shared
let delegate = AppDelegate()
application.delegate = delegate
application.setActivationPolicy(CommandLine.arguments.contains("--selftest") ? .prohibited : CommandLine.arguments.contains("--control") ? .accessory : .regular)
application.run()
