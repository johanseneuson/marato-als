// Draws the app icon from the guide itself. From sensor/ios:
//   swiftc -parse-as-library -o /tmp/icon tools/icon.swift NeckSense/BrainDoctor.swift && /tmp/icon
import AppKit
import SwiftUI

@main
struct Icon {
    @MainActor static func main() {
        let size: CGFloat = 1024, scale: CGFloat = 2.85  // points of icon per point of the drawing's 400 sheet
        let art = ZStack {
            LinearGradient(colors: [Color(red: 0.31, green: 0.52, blue: 0.96), Color(red: 0.11, green: 0.31, blue: 0.85)],
                           startPoint: .top, endPoint: .bottom)
            BrainDoctorDrawing(time: 1.25, bust: true)
                .frame(width: 468 * scale, height: 468 * scale)
                .offset(y: -12 * scale)  // the head and coat, centred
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
