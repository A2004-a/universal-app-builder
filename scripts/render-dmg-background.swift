// Draws public/packaging/dmg-background.png (1200 x 800 at 144 dpi = a 600 x 400 Finder window).
// Usage: swift scripts/render-dmg-background.swift public/packaging/dmg-background.png
import AppKit
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1200, pixelsHigh: 800, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
rep.size = NSSize(width: 600, height: 400)
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
func rgb(_ h: Int, _ a: CGFloat = 1) -> NSColor { NSColor(srgbRed: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: a) }
// Mid tones on purpose: Finder may draw icon names in black or in white, and both stay readable here.
NSGradient(colors: [rgb(0x8f9bc9), rgb(0x6c78ad)])!.draw(in: NSRect(x: 0, y: 0, width: 600, height: 400), angle: -90)
NSGradient(colors: [rgb(0xffffff, 0.22), rgb(0xffffff, 0)])!.draw(fromCenter: NSPoint(x: 300, y: 400), radius: 0, toCenter: NSPoint(x: 300, y: 400), radius: 330, options: [])
func text(_ s: String, _ y: CGFloat, _ size: CGFloat, _ w: NSFont.Weight, _ a: CGFloat) {
    let t = NSAttributedString(string: s, attributes: [.font: NSFont.systemFont(ofSize: size, weight: w), .foregroundColor: NSColor.white.withAlphaComponent(a)])
    t.draw(at: NSPoint(x: (600 - t.size().width) / 2, y: 400 - y - t.size().height))
}
text("Drag the app to Applications", 34, 21, .semibold, 1)
text("Then open it from the Applications folder", 64, 13, .regular, 0.88)
let arrow = NSBezierPath(); arrow.lineWidth = 6; arrow.lineCapStyle = .round; arrow.lineJoinStyle = .round
let y: CGFloat = 230
arrow.move(to: NSPoint(x: 252, y: y)); arrow.line(to: NSPoint(x: 348, y: y))
arrow.move(to: NSPoint(x: 328, y: y + 19)); arrow.line(to: NSPoint(x: 348, y: y)); arrow.line(to: NSPoint(x: 328, y: y - 19))
NSColor.white.setStroke(); arrow.stroke()
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
