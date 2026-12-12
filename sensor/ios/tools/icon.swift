// Turns tools/icon.svg (the guide cut down to brain, face and head mirror) into the app icon. From sensor/ios:
//   swift tools/icon.swift
import AppKit

let size = 1024
guard let art = NSImage(contentsOfFile: "tools/icon.svg") else { fatalError("run from sensor/ios") }
// App icons must have no transparency: an opaque white canvas.
let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
context.setFillColor(CGColor(gray: 1, alpha: 1))
context.fill(CGRect(x: 0, y: 0, width: size, height: size))
NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
let inset = 14.0  // a little air around the 256-unit drawing, so the round corners do not crowd it
art.draw(in: NSRect(x: inset, y: inset, width: Double(size) - 2 * inset, height: Double(size) - 2 * inset))
let png = NSBitmapImageRep(cgImage: context.makeImage()!).representation(using: .png, properties: [:])!
try! png.write(to: URL(fileURLWithPath: "NeckSense/Assets.xcassets/AppIcon.appiconset/icon.png"))
