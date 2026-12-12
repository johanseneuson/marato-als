import SwiftUI

/// The web dashboard's look (app/src/styles.css): white, hairlines, ink, blue and red only where they mean something.
extension Color {
    private static func hex(_ v: UInt32) -> Color {
        Color(red: Double((v >> 16) & 0xff) / 255, green: Double((v >> 8) & 0xff) / 255, blue: Double(v & 0xff) / 255)
    }

    static let ink = hex(0x161616)
    static let dim = hex(0x6e6e6e)
    static let blue_ = hex(0x1d4ed8)
    static let red_ = hex(0xd92d20)
    static let green_ = hex(0x1a7f37)
    static let canvas = hex(0xf6f6f5)
    static let line = hex(0xe5e5e5)
}

/// Full-width buttons: ink when it is the main action, hairline otherwise.
struct BigButton: ButtonStyle {
    var filled = true

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, minHeight: 52)
            .padding(.horizontal, 12)
            .foregroundStyle(filled ? Color.white : Color.ink)
            .background(filled ? Color.ink : Color.white)
            .overlay(RoundedRectangle(cornerRadius: 4).stroke(filled ? Color.clear : Color.line))
            .clipShape(RoundedRectangle(cornerRadius: 4))
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

/// A block of the page: a hairline, then its content. No boxes or shadows.
struct Card<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Rectangle().fill(Color.line).frame(height: 1)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

extension View {
    /// The dashboard's figure panel: light canvas with a hairline border.
    func panel() -> some View {
        background(Color.canvas)
            .overlay(RoundedRectangle(cornerRadius: 4).stroke(Color.line))
            .clipShape(RoundedRectangle(cornerRadius: 4))
    }
}

/// Seconds left, as a large number over a thin bar.
struct Countdown: View {
    let remaining: Int
    let total: Int
    @State private var start = Date()  // the view appears when its measurement window starts

    var body: some View {
        VStack(spacing: 6) {
            Text("Segons restants").font(.footnote).foregroundStyle(Color.dim)
            Text("\(remaining)").font(.system(size: 56, weight: .bold).monospacedDigit()).foregroundStyle(Color.ink)
            // The bar empties every frame; the number above steps once a second.
            TimelineView(.animation) { timeline in
                let left = total > 0 ? min(1, max(0, 1 - timeline.date.timeIntervalSince(start) / Double(total))) : 0
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.line)
                        Capsule().fill(Color.blue_).frame(width: geo.size.width * left)
                    }
                }
            }
            .frame(height: 6)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Queden \(remaining) segons")
    }
}

/// How loud the microphone hears: the louder, the longer the bar and the warmer its end.
struct MicLevel: View {
    let level: Double  // 0...1

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Nivell del micròfon").font(.footnote).foregroundStyle(Color.dim)
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.line)
                    // The gradient spans the whole track and is cut at the level, so a colour always means a loudness.
                    Capsule()
                        .fill(LinearGradient(colors: [.blue_, .green_, .orange, .red_], startPoint: .leading, endPoint: .trailing))
                        .mask(alignment: .leading) { Capsule().frame(width: geo.size.width * level) }
                }
                .animation(.linear(duration: 0.1), value: level)
            }
            .frame(height: 16)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Nivell del micròfon")
        .accessibilityValue("\(Int(level * 100)) %")
    }
}
