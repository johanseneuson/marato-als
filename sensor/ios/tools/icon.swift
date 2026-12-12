// Draws the app icon from the guide itself. From sensor/ios:
//   swiftc -parse-as-library -o /tmp/icon tools/icon.swift NeckSense/BrainDoctor.swift && /tmp/icon
import AppKit
import SwiftUI

@main
struct Icon {
    @MainActor static func main() {
        let size: CGFloat = 1024, scale: CGFloat = 2.6  // points of icon per point of the drawing's 400 sheet
        let art = ZStack {
            Color.white
            BrainDoctorDrawing(time: 1.25)  // the whole character, standing naturally
                .frame(width: 468 * scale, height: 468 * scale)
                .offset(y: -34 * scale)  // centred from head to shoes
        }
        .frame(width: size, height: size)
        .clipped()
        let image = ImageRenderer(content: art).cgImage!
        // App icons must have no transparency.
        let context = CGContext(data: nil, width: Int(size), height: Int(size), bitsPerComponent: 8, bytesPerRow: 0,
                                space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        context.draw(image, in: CGRect(x: 0, y: 0, width: size, height: size))
        let png = NSBitmapImageRep(cgImage: context.makeImage()!).representation(using: .png, properties: [:])!
        try! png.write(to: URL(fileURLWithPath: "NeckSense/Assets.xcassets/AppIcon.appiconset/icon.png"))
    }
}
