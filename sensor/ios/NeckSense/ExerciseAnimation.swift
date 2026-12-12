import SwiftUI

/// Our own simple figure showing the movement to do, looping. Nod is seen from the side, turn and hold from the front.
struct ExerciseAnimation: View {
    enum Movement { case nod, turn, hold }
    let movement: Movement

    var body: some View {
        TimelineView(.animation) { timeline in
            Canvas { context, size in
                let t = timeline.date.timeIntervalSinceReferenceDate
                // Draw in a 200 x 200 square, scaled to fit.
                let k = min(size.width, size.height) / 200
                context.translateBy(x: (size.width - 200 * k) / 2, y: (size.height - 200 * k) / 2)
                context.scaleBy(x: k, y: k)
                switch movement {
                case .nod: drawSide(context, angle: 28 * sin(t * .pi))               // one nod every 2 s
                case .turn: drawFront(context, turn: sin(t * .pi), mouth: 0)
                case .hold: drawFront(context, turn: 0, mouth: max(0, sin(t * 7)))   // head still, talking
                }
            }
        }
        .frame(height: 170)
        .accessibilityLabel(movement == .nod ? "Figure nodding down and up"
                            : movement == .turn ? "Figure turning its head left and right"
                            : "Figure holding its head upright and speaking")
    }

    private var skin: GraphicsContext.Shading { .color(Color(red: 0.93, green: 0.76, blue: 0.62)) }
    private var shirt: GraphicsContext.Shading { .color(.accentColor.opacity(0.85)) }
    private var ink: GraphicsContext.Shading { .color(Color(white: 0.15)) }

    private func body(_ context: GraphicsContext) {
        context.fill(Path(roundedRect: CGRect(x: 45, y: 148, width: 110, height: 60), cornerRadius: 30), with: shirt)
        context.fill(Path(roundedRect: CGRect(x: 86, y: 118, width: 28, height: 40), cornerRadius: 10), with: skin)
    }

    private func drawSide(_ context: GraphicsContext, angle: Double) {
        body(context)
        var head = context
        head.translateBy(x: 100, y: 128)          // the neck pivot
        head.rotate(by: .degrees(angle))
        head.translateBy(x: -100, y: -128)
        head.fill(Path(ellipseIn: CGRect(x: 66, y: 40, width: 72, height: 90)), with: skin)
        var nose = Path()
        nose.move(to: CGPoint(x: 134, y: 76))
        nose.addLine(to: CGPoint(x: 150, y: 92))
        nose.addLine(to: CGPoint(x: 134, y: 96))
        head.fill(nose, with: skin)
        head.fill(Path(ellipseIn: CGRect(x: 118, y: 72, width: 8, height: 8)), with: ink)
        head.fill(Path(ellipseIn: CGRect(x: 86, y: 74, width: 14, height: 22)), with: .color(Color(red: 0.84, green: 0.62, blue: 0.5)))
    }

    private func drawFront(_ context: GraphicsContext, turn: Double, mouth: Double) {
        body(context)
        let shift = 24 * turn                      // features slide towards the side the face turns to
        context.fill(Path(ellipseIn: CGRect(x: 62 + shift * 0.2, y: 36, width: 76 - abs(shift) * 0.3, height: 94)), with: skin)
        for side in [-1.0, 1.0] {
            let x = 100 + shift + side * 17 * (1 - 0.3 * abs(turn))
            context.fill(Path(ellipseIn: CGRect(x: x - 4, y: 72, width: 8, height: 8)), with: ink)
        }
        var nose = Path()
        nose.move(to: CGPoint(x: 100 + shift, y: 82))
        nose.addLine(to: CGPoint(x: 100 + shift * 1.35, y: 97))
        context.stroke(nose, with: ink, style: StrokeStyle(lineWidth: 3, lineCap: .round))
        context.fill(Path(ellipseIn: CGRect(x: 88 + shift, y: 108, width: 24, height: 4 + 10 * mouth)), with: ink)
    }
}
