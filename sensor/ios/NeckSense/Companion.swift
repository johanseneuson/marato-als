import SwiftUI

/// The mascot with what it is saying in a speech bubble: above it on the welcome and results screens,
/// beside it during the test.
struct Companion: View {
    let message: String
    var pose = DoctorPose.idle
    var speaking = false
    var large = false
    var height: CGFloat = 230  // of the large mascot

    var body: some View {
        Group {
            if large {
                VStack(spacing: 0) {
                    bubble(tail: .bottom).opacity(message.isEmpty ? 0 : 1)
                    BrainDoctor(pose: pose, speaking: speaking).frame(height: height)
                }
            } else {
                HStack(spacing: 0) {
                    BrainDoctor(pose: pose, speaking: speaking).frame(width: 108, height: 112)
                    bubble(tail: .leading).opacity(message.isEmpty ? 0 : 1)
                }
            }
        }
        .animation(.spring(response: 0.35, dampingFraction: 0.7), value: message)
    }

    private func bubble(tail: SpeechBubble.Tail) -> some View {
        let problem = pose == .error
        let shape = SpeechBubble(tail: tail)
        return Text(message)
            .font(.title3.weight(.medium))
            .foregroundStyle(problem ? Color.red_ : Color.ink)
            .multilineTextAlignment(large ? .center : .leading)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: large ? .center : .leading)
            .padding(14)
            .padding(tail == .bottom ? .bottom : .leading, SpeechBubble.tailSize)
            .background(shape.fill(Color.canvas))
            .overlay(shape.stroke(problem ? Color.red_ : Color.line, lineWidth: 1.5))
            .id(message)  // each new sentence pops in
            .transition(.scale(scale: 0.9, anchor: tail == .bottom ? .bottom : .leading).combined(with: .opacity))
    }
}

/// A rounded box with a little tail towards whoever is talking.
struct SpeechBubble: Shape {
    enum Tail { case bottom, leading }
    static let tailSize: CGFloat = 11
    let tail: Tail

    func path(in rect: CGRect) -> Path {
        let size = Self.tailSize, radius: CGFloat = 16
        let box = tail == .bottom
            ? CGRect(x: rect.minX, y: rect.minY, width: rect.width, height: rect.height - size)
            : CGRect(x: rect.minX + size, y: rect.minY, width: rect.width - size, height: rect.height)
        var p = Path()
        p.move(to: CGPoint(x: box.minX + radius, y: box.minY))
        p.addArc(tangent1End: CGPoint(x: box.maxX, y: box.minY), tangent2End: CGPoint(x: box.maxX, y: box.maxY), radius: radius)
        p.addArc(tangent1End: CGPoint(x: box.maxX, y: box.maxY), tangent2End: CGPoint(x: box.minX, y: box.maxY), radius: radius)
        if tail == .bottom {
            p.addLine(to: CGPoint(x: box.midX + size, y: box.maxY))
            p.addLine(to: CGPoint(x: box.midX - 2, y: rect.maxY))
            p.addLine(to: CGPoint(x: box.midX - size, y: box.maxY))
        }
        p.addArc(tangent1End: CGPoint(x: box.minX, y: box.maxY), tangent2End: CGPoint(x: box.minX, y: box.minY), radius: radius)
        if tail == .leading {
            p.addLine(to: CGPoint(x: box.minX, y: box.midY + size))
            p.addLine(to: CGPoint(x: rect.minX, y: box.midY + 2))
            p.addLine(to: CGPoint(x: box.minX, y: box.midY - size))
        }
        p.addArc(tangent1End: CGPoint(x: box.minX, y: box.minY), tangent2End: CGPoint(x: box.maxX, y: box.minY), radius: radius)
        p.closeSubpath()
        return p
    }
}
