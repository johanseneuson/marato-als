import SwiftUI

/// What the guide is doing.
enum DoctorPose: String, CaseIterable {
    case idle, hello, thinking, error, celebrate
}

/// The guide, drawn flat in code (our own character): a brain in a doctor's coat, with a head mirror and a
/// stethoscope. It rests, says hi, thinks, worries or celebrates, easing from one pose to the next, and talks
/// while the voice speaks.
struct BrainDoctor: View {
    var pose = DoctorPose.idle
    var speaking = false
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var previous = DoctorPose.idle
    @State private var changed = Date.distantPast

    var body: some View {
        TimelineView(.animation(paused: still)) { timeline in
            BrainDoctorDrawing(time: still ? 1 : timeline.date.timeIntervalSinceReferenceDate, pose: pose,
                               from: previous, blend: still ? 1 : timeline.date.timeIntervalSince(changed) / 0.5,
                               speaking: speaking)
        }
        .onChange(of: pose) { [pose] _ in
            previous = pose
            changed = Date()
        }
        .accessibilityHidden(true)
    }
}

/// Where the body and arms are at one instant; two of these are mixed while changing pose.
private struct Rig {
    var x = 0.0, hop = 0.0, lean = 0.0, stretch = 1.0, step = 0.0
    var leftElbow = CGPoint.zero, leftHand = CGPoint.zero, rightElbow = CGPoint.zero, rightHand = CGPoint.zero
    var leftOpen = 0.0, rightOpen = 0.0, leftTurn = 0.0, rightTurn = 0.0

    static func mix(_ a: Rig, _ b: Rig, _ t: Double) -> Rig {
        func m(_ u: Double, _ v: Double) -> Double { u + (v - u) * t }
        func m(_ u: CGPoint, _ v: CGPoint) -> CGPoint { CGPoint(x: m(u.x, v.x), y: m(u.y, v.y)) }
        return Rig(x: m(a.x, b.x), hop: m(a.hop, b.hop), lean: m(a.lean, b.lean), stretch: m(a.stretch, b.stretch),
                   step: m(a.step, b.step), leftElbow: m(a.leftElbow, b.leftElbow), leftHand: m(a.leftHand, b.leftHand),
                   rightElbow: m(a.rightElbow, b.rightElbow), rightHand: m(a.rightHand, b.rightHand),
                   leftOpen: m(a.leftOpen, b.leftOpen), rightOpen: m(a.rightOpen, b.rightOpen),
                   leftTurn: m(a.leftTurn, b.leftTurn), rightTurn: m(a.rightTurn, b.rightTurn))
    }

    static func of(_ pose: DoctorPose, _ time: Double) -> Rig {
        func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: y) }
        var r = Rig()
        // The relaxed stance every pose starts from: both arms down, breathing.
        let breath = sin(time * 2.4)
        r.hop = 0.5 + breath * 0.5
        r.stretch = 1 + breath * 0.022
        r.lean = sin(time * 1.1) * 0.035
        r.x = sin(time * 1.1) * 6
        r.hop *= 9
        r.leftElbow = p(36, 252 + breath * 4)
        r.leftHand = p(48 - breath * 5, 322 + breath * 4)
        r.rightElbow = p(368, 250 + breath * 4)
        r.rightHand = p(352 + breath * 5, 320 + breath * 4)
        r.leftTurn = 0.2
        r.rightTurn = -0.2
        switch pose {
        case .idle:
            break
        case .hello:
            let wave = sin(time * 8)
            r.rightElbow = p(384, 232)
            r.rightHand = p(378 + wave * 30, 122 + abs(wave) * 10)
            r.rightOpen = 1
            r.rightTurn = wave * 0.45
            r.lean = -0.05 + sin(time * 4) * 0.035
            r.hop = (1 - cos(time * 4)) * 5
        case .thinking:
            let tap = sin(time * 5)
            r.lean = 0.09 + sin(time * 1.3) * 0.02
            r.x = 4
            r.hop = 2 + breath * 2
            r.rightElbow = p(332, 318)
            r.rightHand = p(230 + tap * 3, 257 - max(0, tap) * 4)
            r.rightTurn = -0.6
            r.leftElbow = p(98, 332)
            r.leftHand = p(236, 310)
            r.leftTurn = 1.3
            r.step = max(0, sin(time * 5)) * 0.5  // one foot tapping
        case .error:
            let shake = sin(time * 9) * max(0, sin(time * 1.6))  // shakes its head, pauses, shakes again
            r.x = shake * 12
            r.lean = shake * 0.035
            r.hop = 0
            r.stretch = 0.96 + breath * 0.008
            r.leftElbow = p(12, 266)
            r.leftHand = p(30, 214 + breath * 5)
            r.rightElbow = p(392, 262)
            r.rightHand = p(376, 210 + breath * 5)
            r.leftOpen = 1
            r.rightOpen = 1
            r.leftTurn = -1.0
            r.rightTurn = 1.0
        case .celebrate:
            let beat = time * 6.5
            let up = abs(sin(beat / 2))
            r.hop = up * 34
            r.stretch = 0.93 + up * 0.13
            r.lean = sin(beat / 2) * 0.09
            r.x = sin(beat / 4) * 12
            r.leftElbow = p(4, 208)
            r.leftHand = p(30 + sin(beat) * 14, 104 - up * 16)
            r.rightElbow = p(398, 204)
            r.rightHand = p(372 - sin(beat) * 14, 100 - up * 16)
            r.leftOpen = 1
            r.rightOpen = 1
            r.leftTurn = -0.3 + sin(beat) * 0.25
            r.rightTurn = 0.3 - sin(beat) * 0.25
            r.step = sin(beat / 2)
        }
        return r
    }
}

/// One frame of the character, at `time` seconds.
struct BrainDoctorDrawing: View {
    let time: Double
    var pose = DoctorPose.idle
    var from = DoctorPose.idle
    var blend = 1.0  // 0 = still in `from`, 1 = in `pose`
    var speaking = false
    var bust = false  // head and coat only, for the app icon

    private static func rgb(_ r: Double, _ g: Double, _ b: Double) -> Color { Color(red: r / 255, green: g / 255, blue: b / 255) }
    private let pink = rgb(250, 191, 193), shade = rgb(242, 158, 168), fold = rgb(229, 128, 143), blush = rgb(244, 140, 154)
    private let ink = rgb(52, 48, 54), tongue = rgb(236, 72, 72), coat = rgb(255, 255, 255), coatLine = rgb(176, 188, 205)
    private let scrubs = rgb(92, 176, 190), clog = rgb(112, 175, 228), clogDark = rgb(72, 138, 204), sock = rgb(238, 234, 228)
    private let steel = rgb(190, 200, 214), tube = rgb(62, 78, 108)

    var body: some View {
        Canvas { context, size in
            // Drawn on a 400 x 400 sheet with room around it to move, scaled to fit.
            let k = min(size.width, size.height) / 468
            context.translateBy(x: (size.width - 400 * k) / 2, y: (size.height - 400 * k) / 2)
            context.scaleBy(x: k, y: k)
            draw(context)
        }
    }

    private func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: y) }

    private func line(_ width: Double) -> StrokeStyle { StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round) }

    private func curve(_ from: CGPoint, _ control: CGPoint, _ to: CGPoint) -> Path {
        var path = Path()
        path.move(to: from)
        path.addQuadCurve(to: to, control: control)
        return path
    }

    /// The lumpy outline of the brain.
    private var brain: Path {
        let points = [p(62, 224), p(54, 180), p(70, 137), p(105, 108), p(151, 88), p(204, 82), p(255, 90), p(299, 112),
                      p(330, 148), p(342, 195), p(330, 240), p(298, 272), p(246, 292), p(182, 297), p(122, 288), p(80, 262)]
        let centre = p(196, 190)
        var path = Path()
        path.move(to: points[0])
        for i in points.indices {
            let a = points[i], b = points[(i + 1) % points.count]
            let mid = p((a.x + b.x) / 2, (a.y + b.y) / 2)
            path.addQuadCurve(to: b, control: p(mid.x + (mid.x - centre.x) * 0.17, mid.y + (mid.y - centre.y) * 0.17))
        }
        path.closeSubpath()
        return path
    }

    private func draw(_ context: GraphicsContext) {
        let t = min(1, max(0, blend))
        let eased = t * t * (3 - 2 * t)
        let rig = eased < 1 ? Rig.mix(Rig.of(from, time), Rig.of(pose, time), eased) : Rig.of(pose, time)
        let face = t > 0.3 ? pose : from
        let pose = CGAffineTransform(translationX: 200 + rig.x, y: 350 - rig.hop)
            .rotated(by: rig.lean)
            .scaledBy(x: 1 / rig.stretch.squareRoot(), y: rig.stretch)
            .translatedBy(x: -200, y: -350)

        if !bust {
            // Floor shadow, smaller while in the air.
            let air = min(1, rig.hop / 34)
            let width = 200 - air * 60
            context.fill(Path(ellipseIn: CGRect(x: 196 + rig.x - width / 2, y: 379, width: width, height: 14)),
                         with: .color(.black.opacity(0.09 - air * 0.04)))

            // Legs and clogs: the hips follow the body; the feet lift when stepping or jumping.
            for (side, x) in [(-1.0, 152.0), (1.0, 242.0)] {
                let lift = max(0, rig.step * side) * 20
                let ankle = p(x + side * 10 + rig.x * 0.25, 356 - lift - max(0, rig.hop - 9) * 0.6)
                let hip = p(x, 305).applying(pose)
                context.stroke(curve(hip, p((hip.x + ankle.x) / 2 + side * 20, (hip.y + ankle.y) / 2 + 4), ankle),
                               with: .color(ink), style: line(13))
                var foot = context
                foot.translateBy(x: ankle.x, y: ankle.y)
                foot.rotate(by: .radians(-side * lift * 0.016))
                foot.translateBy(x: -ankle.x, y: -ankle.y)
                foot.fill(Path(roundedRect: CGRect(x: ankle.x - 17, y: ankle.y - 4, width: 34, height: 16), cornerRadius: 7), with: .color(sock))
                var shoe = Path()
                let tip = ankle.x + side * 46
                shoe.move(to: p(ankle.x - side * 22, ankle.y + 9))
                shoe.addQuadCurve(to: p(tip, ankle.y + 24), control: p(ankle.x + side * 36, ankle.y - 3))
                shoe.addQuadCurve(to: p(tip - side * 6, ankle.y + 30), control: p(tip + side * 2, ankle.y + 30))
                shoe.addLine(to: p(ankle.x - side * 18, ankle.y + 30))
                shoe.addQuadCurve(to: p(ankle.x - side * 22, ankle.y + 9), control: p(ankle.x - side * 27, ankle.y + 27))
                foot.fill(shoe, with: .color(clog))
                foot.stroke(curve(p(ankle.x - side * 18, ankle.y + 29), p(ankle.x + side * 14, ankle.y + 31), p(tip - side * 7, ankle.y + 29)),
                               with: .color(clogDark), style: line(5))
                for i in 0..<3 {
                    foot.fill(Path(ellipseIn: CGRect(x: ankle.x + side * Double(4 + i * 10) - 2.5, y: ankle.y + 13 + Double(i) * 2.5, width: 5, height: 5)),
                                 with: .color(clogDark))
                }
            }
        }

        var body = context
        body.concatenate(pose)

        // Arms hang behind the body, unless a hand has to come in front of it.
        let leftInFront = face == .thinking
        func leftArm(_ layer: GraphicsContext) {
            arm(layer, shoulder: p(78, 244), elbow: rig.leftElbow, hand: rig.leftHand, open: rig.leftOpen, turn: rig.leftTurn, side: -1)
        }
        if !leftInFront && !bust { leftArm(body) }

        // Brain: flat pink, a darker crescent below and to the left, and the folds.
        body.fill(brain, with: .color(shade))
        var lit = body
        lit.clip(to: brain)
        lit.fill(brain.applying(CGAffineTransform(translationX: 12, y: -13)), with: .color(pink))
        let folds: [(Double, Double, Double, Double, Double, Double)] = [
            (112, 118, 138, 104, 140, 130), (140, 130, 140, 146, 160, 142), (196, 86, 188, 108, 208, 118), (208, 118, 224, 128, 214, 146),
            (240, 104, 270, 108, 262, 132), (262, 132, 258, 148, 280, 150), (300, 130, 292, 152, 312, 162), (72, 172, 100, 158, 110, 182),
            (110, 182, 116, 196, 100, 204), (66, 214, 84, 200, 98, 228), (316, 196, 290, 190, 294, 214), (330, 224, 310, 232, 306, 252),
            (162, 108, 150, 116, 166, 122), (86, 250, 108, 238, 116, 258), (270, 172, 288, 162, 298, 174),
        ]
        for f in folds {
            lit.stroke(curve(p(f.0, f.1), p(f.2, f.3), p(f.4, f.5)), with: .color(fold), style: line(5))
        }

        coatAndStethoscope(body)
        drawFace(body, face)
        headMirror(body)
        if leftInFront { leftArm(body) }
        if !bust { arm(body, shoulder: p(324, 240), elbow: rig.rightElbow, hand: rig.rightHand, open: rig.rightOpen, turn: rig.rightTurn, side: 1) }
        extras(context, face, eased)
    }

    private func arm(_ context: GraphicsContext, shoulder: CGPoint, elbow: CGPoint, hand: CGPoint, open: Double, turn: Double, side: Double) {
        context.stroke(curve(shoulder, elbow, hand), with: .color(ink), style: line(13))
        glove(context, at: hand, angle: turn, open: open, side: side)
    }

    /// Things around the character: thought dots, a sweat drop and warning sign, or confetti.
    private func extras(_ context: GraphicsContext, _ face: DoctorPose, _ amount: Double) {
        var layer = context
        layer.opacity = amount
        switch face {
        case .thinking:
            let shown = Int(time.truncatingRemainder(dividingBy: 2) / 0.5)
            for (i, dot) in [(316.0, 84.0, 9.0), (344.0, 58.0, 13.0), (378.0, 26.0, 18.0)].enumerated() where i < shown {
                layer.fill(Path(ellipseIn: CGRect(x: dot.0 - dot.2, y: dot.1 - dot.2, width: dot.2 * 2, height: dot.2 * 2)),
                           with: .color(steel))
            }
        case .error:
            let fall = time.truncatingRemainder(dividingBy: 1.6) / 1.6
            let at = p(334, 118 + fall * 46)
            var drop = Path()
            drop.move(to: p(at.x, at.y - 17))
            drop.addQuadCurve(to: p(at.x, at.y + 11), control: p(at.x + 22, at.y + 10))
            drop.addQuadCurve(to: p(at.x, at.y - 17), control: p(at.x - 22, at.y + 10))
            var tear = layer
            tear.opacity = amount * (1 - fall * fall)
            tear.fill(drop, with: .color(clog))
            let size = 24 + sin(time * 6) * 2
            layer.fill(Path(ellipseIn: CGRect(x: 366 - size, y: 46 - size, width: size * 2, height: size * 2)),
                       with: .color(Self.rgb(217, 45, 32)))
            layer.stroke(curve(p(366, 33), p(366, 40), p(366, 49)), with: .color(.white), style: line(8))
            layer.fill(Path(ellipseIn: CGRect(x: 361.5, y: 56, width: 9, height: 9)), with: .color(.white))
        case .celebrate:
            let colors = [Self.rgb(29, 78, 216), Self.rgb(236, 72, 72), Self.rgb(250, 190, 60), scrubs, blush]
            for i in 0..<34 {
                let seed = Double(i) * 0.618034
                let fall = (time * (0.22 + (seed * 7).truncatingRemainder(dividingBy: 0.16)) + seed * 3).truncatingRemainder(dividingBy: 1)
                var bit = layer
                bit.translateBy(x: (seed * 913).truncatingRemainder(dividingBy: 440) - 20 + sin(time * 2 + seed * 20) * 9,
                                y: -30 + fall * 430)
                bit.rotate(by: .radians(time * 3 + seed * 11))
                bit.opacity = amount * min(1, (1 - fall) * 4)
                bit.fill(Path(roundedRect: CGRect(x: -6, y: -3.5, width: 12, height: 7), cornerRadius: 2), with: .color(colors[i % colors.count]))
            }
        case .idle, .hello:
            break
        }
    }

    private func coatAndStethoscope(_ context: GraphicsContext) {
        var jacket = Path()
        jacket.move(to: p(72, 246))
        jacket.addQuadCurve(to: p(196, 272), control: p(128, 250))
        jacket.addQuadCurve(to: p(326, 240), control: p(268, 248))
        jacket.addQuadCurve(to: p(322, 316), control: p(338, 280))
        jacket.addQuadCurve(to: p(78, 318), control: p(200, 342))
        jacket.addQuadCurve(to: p(72, 246), control: p(58, 282))
        context.fill(jacket, with: .color(coat))
        context.stroke(jacket, with: .color(coatLine), style: line(3))

        var shirt = Path()
        shirt.move(to: p(156, 265))
        shirt.addQuadCurve(to: p(238, 263), control: p(197, 280))
        shirt.addLine(to: p(197, 312))
        shirt.closeSubpath()
        context.fill(shirt, with: .color(scrubs))
        for side in [-1.0, 1.0] {
            var lapel = Path()
            lapel.move(to: p(197 + side * 42, 263))
            lapel.addLine(to: p(197 + side * 56, 292))
            lapel.addLine(to: p(197 + side * 36, 294))
            lapel.addLine(to: p(197, 314))
            lapel.addLine(to: p(197 + side * 32, 271))
            lapel.closeSubpath()
            context.fill(lapel, with: .color(coat))
            context.stroke(lapel, with: .color(coatLine), style: line(3))
        }
        context.stroke(curve(p(197, 314), p(198, 322), p(198, 330)), with: .color(coatLine), style: line(2.5))
        for y in [316.0, 326.0] {
            context.fill(Path(ellipseIn: CGRect(x: 205, y: y - 4, width: 8, height: 8)), with: .color(coatLine))
        }
        // Pocket with a pen.
        context.stroke(Path(roundedRect: CGRect(x: 262, y: 290, width: 40, height: 24), cornerRadius: 6), with: .color(coatLine), style: line(3))
        context.stroke(curve(p(272, 278), p(273, 286), p(273, 295)), with: .color(clogDark), style: line(6))

        // Stethoscope.
        context.stroke(curve(p(120, 259), p(108, 312), p(140, 314)), with: .color(tube), style: line(7))
        context.stroke(curve(p(268, 255), p(256, 292), p(236, 297)), with: .color(tube), style: line(7))
        context.fill(Path(ellipseIn: CGRect(x: 229, y: 291, width: 13, height: 13)), with: .color(steel))
        context.fill(Path(ellipseIn: CGRect(x: 136, y: 302, width: 27, height: 27)), with: .color(steel))
        context.stroke(Path(ellipseIn: CGRect(x: 136, y: 302, width: 27, height: 27)), with: .color(tube), style: line(3))
        context.fill(Path(ellipseIn: CGRect(x: 144, y: 310, width: 11, height: 11)), with: .color(tube))
    }

    private func drawFace(_ context: GraphicsContext, _ face: DoctorPose) {
        let blink = exp(-pow((time.truncatingRemainder(dividingBy: 3.1) - 0.2) / 0.08, 2))
        let open = 33 - 29 * blink
        var look = CGPoint(x: sin(time * 1.05) * 4, y: 0)
        if face == .thinking { look = p(7 + sin(time * 0.9) * 3, -9) }
        if face == .error { look = p(0, 4) }
        for (side, x) in [(-1.0, 160.0), (1.0, 236.0)] {
            if face == .celebrate {  // eyes shut with joy
                context.stroke(curve(p(x - 14, 199), p(x, 176), p(x + 14, 199)), with: .color(ink), style: line(7))
                continue
            }
            let eye = p(x + look.x, 194 + look.y)
            context.fill(Path(ellipseIn: CGRect(x: eye.x - 11, y: eye.y - open / 2, width: 22, height: open)), with: .color(ink))
            if open > 10 {
                context.fill(Path(ellipseIn: CGRect(x: eye.x - 5, y: eye.y - 12, width: 8, height: 9)), with: .color(.white))
            }
            if face == .error {  // worried brows, raised in the middle
                context.stroke(curve(p(x + side * 16, 172), p(x + side * 2, 168), p(x - side * 12, 160)), with: .color(ink), style: line(6))
            }
            if face == .thinking {  // one brow up
                let y = side > 0 ? 158.0 : 168.0
                context.stroke(curve(p(x - 13 + look.x, y + 3), p(x + look.x, y - 5), p(x + 13 + look.x, y + 2)), with: .color(ink), style: line(6))
            }
        }
        for x in [128.0, 270.0] {
            context.fill(Path(ellipseIn: CGRect(x: x - 14, y: 217, width: 28, height: 16)), with: .color(blush.opacity(0.75)))
        }
        let talk = abs(sin(time * 9))
        if !speaking && face == .thinking {  // "hmm", off to one side
            context.stroke(curve(p(194, 231), p(208, 224), p(222, 229)), with: .color(ink), style: line(6))
            return
        }
        if !speaking && face == .error {  // a wobbly frown
            var frown = Path()
            frown.move(to: p(176, 238))
            frown.addQuadCurve(to: p(198, 229), control: p(184, 224))
            frown.addQuadCurve(to: p(220, 238), control: p(212, 224))
            context.stroke(frown, with: .color(ink), style: line(6))
            return
        }
        // An open smile; it opens and closes while speaking.
        let height = speaking ? 8 + 28 * talk : face == .celebrate ? 40 : face == .hello ? 30 : 22
        var mouth = Path()
        mouth.move(to: p(175, 217))
        mouth.addQuadCurve(to: p(221, 217), control: p(198, 222))
        mouth.addCurve(to: p(175, 217), control1: p(222, 217 + height * 1.45), control2: p(174, 217 + height * 1.45))
        context.fill(mouth, with: .color(ink))
        var inside = context
        inside.clip(to: mouth)
        inside.fill(Path(ellipseIn: CGRect(x: 182, y: 217 + height * 0.68, width: 34, height: 22)), with: .color(tongue))
    }

    private func headMirror(_ context: GraphicsContext) {
        context.stroke(curve(p(86, 146), p(196, 112), p(315, 148)), with: .color(tube), style: line(9))
        let disc = CGRect(x: 171, y: 104, width: 52, height: 52)
        context.fill(Path(ellipseIn: disc), with: .color(steel))
        context.stroke(Path(ellipseIn: disc), with: .color(tube), style: line(5))
        context.fill(Path(ellipseIn: CGRect(x: 191, y: 124, width: 12, height: 12)), with: .color(tube))
        context.stroke(curve(p(181, 126), p(183, 114), p(195, 111)), with: .color(.white), style: line(5))
    }

    /// A round cartoon glove: a mitten with a thumb, whose fingers come out as `open` goes to 1.
    private func glove(_ context: GraphicsContext, at centre: CGPoint, angle: Double, open: Double, side: Double) {
        var hand = context
        hand.translateBy(x: centre.x, y: centre.y)
        hand.rotate(by: .radians(angle))
        hand.fill(Path(ellipseIn: CGRect(x: -18, y: -18, width: 36, height: 36)), with: .color(ink))
        let digits = [(-side * 1.35, 22.0 + open * 3), (-0.45, open * 32), (0.0, open * 37), (0.45, open * 32)]
        for (tilt, length) in digits where length > 6 {
            var digit = hand
            digit.rotate(by: .radians(tilt))
            digit.fill(Path(roundedRect: CGRect(x: -6, y: -length - 4, width: 12, height: length + 4), cornerRadius: 6), with: .color(ink))
        }
    }
}
