import SwiftUI

/// Colours from memory/DESIGN.md, with lighter versions for dark mode. Nothing else is coloured.
extension Color {
    private static func adaptive(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
                           blue: CGFloat(hex & 0xff) / 255, alpha: 1)
        })
    }

    static let blue_ = adaptive(0x2a6fbf, 0x6aa8ec)
    static let red_ = adaptive(0xd92d20, 0xff6b5e)
    static let green_ = adaptive(0x1a7f37, 0x4cc26a)
    static let canvas = adaptive(0xf6f6f5, 0x0f0f10)
    static let surface = adaptive(0xffffff, 0x1b1b1d)
    static let line = adaptive(0xe5e5e5, 0x333336)
    /// Text on a filled button.
    static let onFill = adaptive(0xffffff, 0x0f0f10)
}

/// Full-width, tall buttons that are easy to hit.
struct BigButton: ButtonStyle {
    var filled = true

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.title3.weight(.semibold))
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, minHeight: 56)
            .padding(.horizontal, 16)
            .foregroundStyle(filled ? Color.onFill : Color.blue_)
            .background(filled ? Color.blue_ : Color.surface)
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(filled ? Color.clear : Color.line))
            .clipShape(RoundedRectangle(cornerRadius: 8))
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

/// A white block with a hairline border.
struct Card<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .background(Color.surface)
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.line))
            .clipShape(RoundedRectangle(cornerRadius: 8))
    }
}

/// Seconds left, as a ring that empties.
struct Countdown: View {
    let remaining: Int
    let total: Int

    var body: some View {
        ZStack {
            Circle().stroke(Color.line, lineWidth: 8)
            Circle().trim(from: 0, to: total > 0 ? CGFloat(remaining) / CGFloat(total) : 0)
                .stroke(Color.blue_, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text("\(remaining)").font(.system(size: 52, weight: .bold, design: .monospaced))
        }
        .frame(width: 132, height: 132)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(remaining) seconds left")
    }
}
