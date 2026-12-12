import SwiftUI

/// The guide: a small brain (our own drawing) that says what to do. It blinks, floats a little and moves its mouth
/// while the voice is speaking. It never comments on results.
struct Companion: View {
    let message: String
    var speaking = false

    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            BrainFace(speaking: speaking).frame(width: 72, height: 64).accessibilityHidden(true)
            Text(message)
                .font(.title3.weight(.medium))
                .foregroundStyle(Color.ink)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(Color.canvas)
                .clipShape(RoundedRectangle(cornerRadius: 12))
        }
    }
}

struct BrainFace: View {
    var speaking = false
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        TimelineView(.animation(paused: still)) { timeline in
            Canvas { context, size in
                let t = still ? 1 : timeline.date.timeIntervalSinceReferenceDate
                let k = min(size.width / 100, size.height / 90)
                context.translateBy(x: (size.width - 100 * k) / 2, y: (size.height - 90 * k) / 2 + CGFloat(sin(t * 2)) * 2)
                context.scaleBy(x: k, y: k)
                let pink = GraphicsContext.Shading.color(Color(red: 0.97, green: 0.74, blue: 0.78))
                let ink = GraphicsContext.Shading.color(.ink)
                let line = StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round)

                // Outline: a ring of soft bumps.
                var brain = Path()
                let points: [CGPoint] = [(18, 62), (8, 46), (16, 28), (31, 14), (50, 12), (69, 14), (84, 28), (92, 46), (82, 62), (66, 74), (50, 76), (34, 74)]
                    .map { CGPoint(x: $0.0, y: $0.1) }
                let centre = CGPoint(x: 50, y: 46)
                brain.move(to: points[0])
                for i in points.indices {
                    let a = points[i], b = points[(i + 1) % points.count]
                    let mid = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
                    brain.addQuadCurve(to: b, control: CGPoint(x: mid.x + (mid.x - centre.x) * 0.28, y: mid.y + (mid.y - centre.y) * 0.28))
                }
                context.fill(brain, with: pink)
                context.stroke(brain, with: ink, style: line)

                // Folds.
                var folds = Path()
                folds.move(to: CGPoint(x: 50, y: 12))
                folds.addQuadCurve(to: CGPoint(x: 50, y: 32), control: CGPoint(x: 43, y: 22))
                folds.move(to: CGPoint(x: 22, y: 36))
                folds.addQuadCurve(to: CGPoint(x: 37, y: 27), control: CGPoint(x: 27, y: 25))
                folds.move(to: CGPoint(x: 78, y: 36))
                folds.addQuadCurve(to: CGPoint(x: 63, y: 27), control: CGPoint(x: 73, y: 25))
                context.stroke(folds, with: ink, style: line)

                // Eyes (a short blink every four seconds) and cheeks.
                let open: CGFloat = t.truncatingRemainder(dividingBy: 4) < 0.14 ? 1.5 : 9
                for x in [37.0, 63.0] {
                    context.fill(Path(ellipseIn: CGRect(x: x - 3.5, y: 46 - open / 2, width: 7, height: open)), with: ink)
                }
                for x in [27.0, 73.0] {
                    context.fill(Path(ellipseIn: CGRect(x: x - 5, y: 52, width: 10, height: 6)),
                                 with: .color(Color(red: 0.93, green: 0.5, blue: 0.56).opacity(0.7)))
                }

                // Mouth: opens and closes while speaking, else smiles.
                if speaking {
                    let height = 3 + 7 * abs(CGFloat(sin(t * 11)))
                    context.fill(Path(ellipseIn: CGRect(x: 44, y: 55, width: 12, height: height)), with: ink)
                } else {
                    var smile = Path()
                    smile.move(to: CGPoint(x: 43, y: 56))
                    smile.addQuadCurve(to: CGPoint(x: 57, y: 56), control: CGPoint(x: 50, y: 64))
                    context.stroke(smile, with: ink, style: line)
                }
            }
        }
    }
}
