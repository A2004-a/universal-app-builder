/**
 * Writes a complete Xcode project for an iPhone and iPad app that shows packaged web files, in plain JavaScript, on any system.
 *
 * XcodeProject.files(options) returns WebApp.xcodeproj, the Swift program, Info.plist, the privacy manifest and the asset
 * catalogue. Add www/ (the web files) and Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png next to them, open
 * WebApp.xcodeproj, choose a team and press Run.
 *
 * The program serves the files from app://localhost instead of file://. WebKit blocks JavaScript modules and fetch() on
 * file://, which left most modern web apps blank.
 */
const XcodeProject = (() => {
  const xml = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const PLIST = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n';
  const SWIFT = String.raw`import SwiftUI
import UniformTypeIdentifiers
import WebKit

@main
struct WebApp: App {
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(__COLOR__).ignoresSafeArea()
                WebView()__FULL__
            }
        }
    }
}

/// Serves the files in www/ as app://localhost, so JavaScript modules, fetch() and WebAssembly work as on a web server.
final class Files: NSObject, WKURLSchemeHandler {
    static let start = URL(string: "app://localhost/index.html")!
    private let root = (Bundle.main.resourceURL ?? Bundle.main.bundleURL).appendingPathComponent("www").resolvingSymlinksInPath().standardizedFileURL
    private var live = Set<ObjectIdentifier>()
    private static let types = [
        "html": "text/html", "htm": "text/html", "js": "text/javascript", "mjs": "text/javascript", "cjs": "text/javascript",
        "css": "text/css", "json": "application/json", "map": "application/json", "webmanifest": "application/manifest+json",
        "wasm": "application/wasm", "svg": "image/svg+xml", "webp": "image/webp", "avif": "image/avif", "ico": "image/x-icon",
        "woff": "font/woff", "woff2": "font/woff2", "ttf": "font/ttf", "otf": "font/otf", "glb": "model/gltf-binary",
        "gltf": "model/gltf+json", "txt": "text/plain", "md": "text/plain", "webm": "video/webm",
    ]

    private static func mime(_ ext: String) -> String {
        let e = ext.lowercased()
        let t = types[e] ?? UTType(filenameExtension: e)?.preferredMIMEType ?? "application/octet-stream"
        return t.hasPrefix("text/") || t.hasSuffix("json") ? t + "; charset=utf-8" : t
    }

    private func file(for url: URL) -> URL? {
        let rel = url.path.split(separator: "/").joined(separator: "/")
        let f = root.appendingPathComponent(rel.isEmpty ? "index.html" : rel).resolvingSymlinksInPath().standardizedFileURL
        guard f.path == root.path || f.path.hasPrefix(root.path + "/") else { return nil }
        var dir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: f.path, isDirectory: &dir) else {
            return f.pathExtension.isEmpty ? root.appendingPathComponent("index.html") : nil // a route of a single-page app
        }
        return dir.boolValue ? f.appendingPathComponent("index.html") : f
    }

    /// nil: send the whole file. Empty: the range is outside the file. Video and audio need this.
    private static func range(_ header: String, _ size: Int) -> Range<Int>? {
        guard header.hasPrefix("bytes="), !header.contains(",") else { return nil }
        let p = header.dropFirst(6).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard p.count == 2 else { return nil }
        if p[0].isEmpty { guard let n = Int(p[1]) else { return nil }; return max(0, size - n)..<size }
        guard let a = Int(p[0]) else { return nil }
        let b = min(size - 1, Int(p[1]) ?? size - 1)
        return a <= b ? a..<(b + 1) : 0..<0
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var status = 200
        var head = ["Cache-Control": "no-cache", "Accept-Ranges": "bytes"]
        var body = Data()
        if let f = file(for: url), let d = try? Data(contentsOf: f, options: .mappedIfSafe) {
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
}

struct WebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(Files(), forURLScheme: "app")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.uiDelegate = context.coordinator
        web.navigationDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = true
        web.load(URLRequest(url: Files.start))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
        private var saved: [ObjectIdentifier: URL] = [:]

        private var top: UIViewController? {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            var c = scenes.flatMap(\.windows).first(where: \.isKeyWindow)?.rootViewController
            while let next = c?.presentedViewController, !next.isBeingDismissed { c = next }
            return c
        }

        // MARK: links

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.cancel) }
            if action.shouldPerformDownload { return decisionHandler(.download) }
            switch scheme {
            case "app", "about", "blob", "data": decisionHandler(.allow)
            case "http", "https":
                // A tapped link that leaves the app opens in Safari. Frames, forms and scripts stay, so sign-in works.
                if action.navigationType == .linkActivated, action.targetFrame?.isMainFrame ?? true, webView.url?.scheme == "app" {
                    UIApplication.shared.open(url)
                    return decisionHandler(.cancel)
                }
                decisionHandler(.allow)
            case "file", "javascript": decisionHandler(.cancel)
            default:
                if action.navigationType == .linkActivated { UIApplication.shared.open(url) } // mailto:, tel:, maps:
                decisionHandler(.cancel)
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            decisionHandler(response.canShowMIMEType ? .allow : .download)
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            guard let url = action.request.url else { return nil }
            if ["http", "https"].contains(url.scheme ?? "") { UIApplication.shared.open(url) } else { webView.load(action.request) }
            return nil
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

        // MARK: saved files: iOS asks where to put them

        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
        func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

        func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let file = dir.appendingPathComponent(suggestedFilename.replacingOccurrences(of: "/", with: "-"))
            saved[ObjectIdentifier(download)] = file
            completionHandler(file)
        }

        func downloadDidFinish(_ download: WKDownload) {
            guard let file = saved.removeValue(forKey: ObjectIdentifier(download)), let top = top else { return }
            let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = top.view
            share.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.maxY - 1, width: 1, height: 1)
            top.present(share, animated: true)
        }

        func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
            saved.removeValue(forKey: ObjectIdentifier(download))
            show(alert("The file could not be saved. " + error.localizedDescription, [("OK", .default, {})]), else: {})
        }

        // MARK: camera, microphone and messages

        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(origin.protocol == "app" ? .grant : .prompt) // iOS itself still asks the person once
        }

        private func alert(_ text: String, _ buttons: [(String, UIAlertAction.Style, () -> Void)]) -> UIAlertController {
            let a = UIAlertController(title: nil, message: text, preferredStyle: .alert)
            for (title, style, run) in buttons { a.addAction(UIAlertAction(title: title, style: style) { _ in run() }) }
            return a
        }

        // WebKit stops the app when a message is never answered, so it is answered even when nothing can be shown.
        private func show(_ a: UIAlertController, else answer: () -> Void) {
            if let top = top { top.present(a, animated: true) } else { answer() }
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            show(alert(message, [("OK", .default, completionHandler)]), else: completionHandler)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            show(alert(message, [("Cancel", .cancel, { completionHandler(false) }), ("OK", .default, { completionHandler(true) })]), else: { completionHandler(false) })
        }

        func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
            var field: UITextField?
            let a = alert(prompt, [("Cancel", .cancel, { completionHandler(nil) }), ("OK", .default, { completionHandler(field?.text) })])
            a.addTextField { $0.text = defaultText; field = $0 }
            show(a, else: { completionHandler(nil) })
        }
    }
}
`;

  /** Apple allows letters, digits, hyphens and dots only. */
  const bundleId = (id) => String(id || '').trim().replace(/_/g, '-');
  /** Apple allows one to three numbers only. */
  const version = (v) => (/^\d+(\.\d+){0,2}/.exec(String(v || '').trim()) || ['1.0'])[0];

  function infoPlist(o) {
    const all = { portrait: ['Portrait'], landscape: ['LandscapeLeft', 'LandscapeRight'] }[o.orientation] || ['Portrait', 'PortraitUpsideDown', 'LandscapeLeft', 'LandscapeRight'];
    const list = `<array>${all.map((x) => `<string>UIInterfaceOrientation${x}</string>`).join('')}</array>`;
    const rows = [['CFBundleDevelopmentRegion', '<string>en</string>'], ['CFBundleDisplayName', `<string>${xml(o.name)}</string>`], ['CFBundleExecutable', '<string>$(EXECUTABLE_NAME)</string>'], ['CFBundleIdentifier', '<string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>'],
      ['CFBundleInfoDictionaryVersion', '<string>6.0</string>'], ['CFBundleName', '<string>$(PRODUCT_NAME)</string>'], ['CFBundlePackageType', '<string>APPL</string>'], ['CFBundleShortVersionString', '<string>$(MARKETING_VERSION)</string>'], ['CFBundleVersion', '<string>$(CURRENT_PROJECT_VERSION)</string>'],
      ['ITSAppUsesNonExemptEncryption', '<false/>'], ['LSRequiresIPhoneOS', '<true/>'],
      ...(o.camera ? [['NSCameraUsageDescription', `<string>${xml(o.name)} uses the camera when you ask it to.</string>`]] : []),
      ...(o.mic ? [['NSMicrophoneUsageDescription', `<string>${xml(o.name)} uses the microphone when you ask it to.</string>`]] : []),
      ...(o.geo ? [['NSLocationWhenInUseUsageDescription', `<string>${xml(o.name)} uses your location while you use the app.</string>`]] : []),
      ['UILaunchScreen', '<dict/>'], ...(all.length < 4 ? [['UIRequiresFullScreen', '<true/>']] : []), ['UISupportedInterfaceOrientations', list], ['UISupportedInterfaceOrientations~ipad', list]];
    return `${PLIST}<dict>\n${rows.map(([k, v]) => `\t<key>${k}</key>\n\t${v}\n`).join('')}</dict>\n</plist>\n`;
  }

  function pbxproj(o) {
    const id = (n) => `0AB0000000000000000000${String(n).padStart(2, '0')}`; // 24 hex digits; fixed, so the same app gives the same project
    const FILES = [['WebApp.swift', 'sourcecode.swift', 'Sources'], ['Assets.xcassets', 'folder.assetcatalog', 'Resources'], ['PrivacyInfo.xcprivacy', 'text.xml', 'Resources'], ['www', 'folder', 'Resources'], ['Info.plist', 'text.plist.xml', null]];
    const ref = (i) => id(10 + i); const build = (i) => id(20 + i);
    const phase = (p) => FILES.map((f, i) => (f[2] === p ? `${build(i)},` : '')).join('');
    const config = (n, name, set) => `\t\t${id(n)} = {isa = XCBuildConfiguration; name = ${name}; buildSettings = {${Object.entries(set).map(([k, v]) => `${k} = ${JSON.stringify(String(v))};`).join(' ')}}; };\n`;
    const base = { ALWAYS_SEARCH_USER_PATHS: 'NO', CLANG_ENABLE_MODULES: 'YES', IPHONEOS_DEPLOYMENT_TARGET: '15.0', SDKROOT: 'iphoneos', SWIFT_VERSION: '5.0' };
    const app = { ASSETCATALOG_COMPILER_APPICON_NAME: 'AppIcon', CODE_SIGN_STYLE: 'Automatic', CURRENT_PROJECT_VERSION: o.code || 1, GENERATE_INFOPLIST_FILE: 'NO', INFOPLIST_FILE: 'Info.plist', LD_RUNPATH_SEARCH_PATHS: '$(inherited) @executable_path/Frameworks',
      MARKETING_VERSION: version(o.version), PRODUCT_BUNDLE_IDENTIFIER: bundleId(o.id), PRODUCT_NAME: 'WebApp', TARGETED_DEVICE_FAMILY: '1,2' };
    const configs = (n, a, b) => `\t\t${id(n)} = {isa = XCConfigurationList; buildConfigurations = (${id(a)}, ${id(b)}); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };\n`;
    return `// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {};\n\tobjectVersion = 56;\n\tobjects = {\n`
      + FILES.map(([name, type, p], i) => `\t\t${ref(i)} = {isa = PBXFileReference; lastKnownFileType = ${type}; path = ${JSON.stringify(name)}; sourceTree = "<group>"; };\n${p ? `\t\t${build(i)} = {isa = PBXBuildFile; fileRef = ${ref(i)}; };\n` : ''}`).join('')
      + `\t\t${id(1)} = {isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = WebApp.app; sourceTree = BUILT_PRODUCTS_DIR; };\n`
      + `\t\t${id(2)} = {isa = PBXGroup; children = (${FILES.map((f, i) => `${ref(i)},`).join('')}${id(3)},); sourceTree = "<group>"; };\n`
      + `\t\t${id(3)} = {isa = PBXGroup; children = (${id(1)},); name = Products; sourceTree = "<group>"; };\n`
      + `\t\t${id(4)} = {isa = PBXNativeTarget; buildConfigurationList = ${id(32)}; buildPhases = (${id(5)},${id(6)},${id(7)},); buildRules = (); dependencies = (); name = WebApp; productName = WebApp; productReference = ${id(1)}; productType = "com.apple.product-type.application"; };\n`
      + `\t\t${id(5)} = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (${phase('Sources')}); runOnlyForDeploymentPostprocessing = 0; };\n`
      + `\t\t${id(6)} = {isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; };\n`
      + `\t\t${id(7)} = {isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = (${phase('Resources')}); runOnlyForDeploymentPostprocessing = 0; };\n`
      + `\t\t${id(8)} = {isa = PBXProject; attributes = {BuildIndependentTargetsInParallel = 1; LastUpgradeCheck = 2600; }; buildConfigurationList = ${id(31)}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base,); mainGroup = ${id(2)}; productRefGroup = ${id(3)}; projectDirPath = ""; projectRoot = ""; targets = (${id(4)},); };\n`
      + config(33, 'Debug', { ...base, ENABLE_TESTABILITY: 'YES', ONLY_ACTIVE_ARCH: 'YES', SWIFT_OPTIMIZATION_LEVEL: '-Onone', DEBUG_INFORMATION_FORMAT: 'dwarf' }) + config(34, 'Release', { ...base, SWIFT_OPTIMIZATION_LEVEL: '-O', SWIFT_COMPILATION_MODE: 'wholemodule', VALIDATE_PRODUCT: 'YES', DEBUG_INFORMATION_FORMAT: 'dwarf-with-dsym' })
      + config(35, 'Debug', app) + config(36, 'Release', app) + configs(31, 33, 34) + configs(32, 35, 36)
      + `\t};\n\trootObject = ${id(8)};\n}\n`;
  }

  function colour(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    return m ? `red: ${m.slice(1).map((x) => (parseInt(x, 16) / 255).toFixed(3)).map((v, i) => (i ? `${['', 'green', 'blue'][i]}: ${v}` : v)).join(', ')}` : 'uiColor: .systemBackground';
  }

  const STEPS = (name) => [`${name} for iPhone and iPad`, '', 'On a Mac with Xcode 26 or newer:', '',
    '1. Double-click WebApp.xcodeproj.',
    '2. Click WebApp at the top of the left list > Signing & Capabilities > choose your Team.',
    '3. Pick a Simulator or your iPhone at the top and press Run.', '',
    '- A free Apple ID works for your own iPhone; the app must be installed again every 7 days.',
    '- TestFlight and the App Store need the paid Apple Developer Program: Product > Archive.',
    '- To change the app, replace the files in www/ and press Run again.', '',
    'JavaScript modules, fetch(), saved data, messages, downloads and links to other sites work. Notifications need extra Swift code.'];

  /** o: { name, id, version, code, background '#rrggbb', fullscreen, orientation 'any'|'portrait'|'landscape', camera, mic, geo } */
  function files(o) {
    return [
      ['WebApp.xcodeproj/project.pbxproj', pbxproj(o)],
      ['WebApp.swift', SWIFT.replace('__COLOR__', () => colour(o.background)).replace('__FULL__', o.fullscreen ? '.ignoresSafeArea()' : '')],
      ['Info.plist', infoPlist(o)],
      ['PrivacyInfo.xcprivacy', `${PLIST}<dict>\n\t<key>NSPrivacyTracking</key>\n\t<false/>\n\t<key>NSPrivacyTrackingDomains</key>\n\t<array/>\n\t<key>NSPrivacyCollectedDataTypes</key>\n\t<array/>\n\t<key>NSPrivacyAccessedAPITypes</key>\n\t<array/>\n</dict>\n</plist>\n`],
      ['Assets.xcassets/Contents.json', '{"info":{"author":"xcode","version":1}}\n'],
      ['Assets.xcassets/AppIcon.appiconset/Contents.json', '{"images":[{"filename":"AppIcon-1024.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}\n'],
    ].map(([name, text]) => ({ name, data: new TextEncoder().encode(text) }));
  }

  return { files, bundleId, version, steps: STEPS };
})();
