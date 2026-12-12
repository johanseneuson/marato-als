import SwiftUI

typealias SyllableRound = (syllable: String, result: Syllables.Result)

/// The four neck measurements, sent to the dashboard as they are.
struct NeckResults: View {
    let features: NeckFeatures

    var body: some View {
        Card {
            title("Neck movement", .blue_)
            row("Peak speed", String(format: "%.0f °/s", features.neck_peak_vel_dps), "95th percentile of head speed")
            Rectangle().fill(Color.line).frame(height: 1)
            row("Smoothness", String(format: "%.1f", features.neck_smoothness), "Log dimensionless jerk; closer to 0 is smoother")
            Rectangle().fill(Color.line).frame(height: 1)
            row("Off-plane movement", String(format: "%.2f", features.neck_offplane_ratio), "0 means purely in the asked direction")
            Rectangle().fill(Color.line).frame(height: 1)
            row("Held upright", String(format: "%.1f s", features.hold_s), "Longest stretch within 10° of the start pose")
        }
    }

    private func row(_ name: String, _ value: String, _ note: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(name)
                Spacer()
                Text(value).font(.title2.weight(.semibold).monospacedDigit())
            }
            Text(note).font(.footnote).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Syllable rate next to the groups in real VOC-ALS recordings.
struct VoiceResults: View {
    let rounds: [SyllableRound]
    let rate: Double?
    private let top = 6.0  // right end of the scale, syllables per second

    var body: some View {
        Card {
            title("Voice: pa, ta, ka", .red_)
            ForEach(rounds, id: \.syllable) { round in
                HStack {
                    Text("/\(round.syllable)/")
                    Text("\(round.result.syllables) heard").font(.footnote).foregroundStyle(.secondary)
                    Spacer()
                    Text(round.result.rate.map { String(format: "%.2f /s", $0) } ?? "too few").monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
            if let rate {
                Rectangle().fill(Color.line).frame(height: 1)
                HStack(alignment: .firstTextBaseline) {
                    Text("Syllables per second")
                    Spacer()
                    Text(String(format: "%.2f", rate)).font(.largeTitle.weight(.semibold).monospacedDigit())
                        .foregroundStyle(Color.blue_)
                }
                .accessibilityElement(children: .combine)
                ForEach(Syllables.reference, id: \.group) { group in
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(group.group): \(String(format: "%.1f", group.median)) (\(String(format: "%.1f–%.1f", group.q25, group.q75)))")
                            .font(.footnote)
                        bar(group.q25, group.q75, median: group.median, you: rate)
                    }
                    .accessibilityElement(children: .combine)
                }
                Text("Blue line: this test. Grey: median and middle half in real VOC-ALS recordings (Italian, one phone, apparently paced, so faster is expected here). Indicative only, not a diagnosis; not used by the forecast.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
        }
    }

    private func bar(_ low: Double, _ high: Double, median: Double, you: Double) -> some View {
        GeometryReader { geo in
            let x = { (v: Double) in geo.size.width * CGFloat(min(v, top) / top) }
            ZStack(alignment: .leading) {
                Capsule().fill(Color.line).frame(height: 2)
                Rectangle().fill(Color.secondary.opacity(0.35)).frame(width: x(high) - x(low), height: 10).offset(x: x(low))
                Rectangle().fill(Color.secondary).frame(width: 2, height: 14).offset(x: x(median))
                Rectangle().fill(Color.blue_).frame(width: 3, height: 18).offset(x: x(you))
            }
            .frame(maxHeight: .infinity)
        }
        .frame(height: 20)
    }
}

/// A square colour key and a heading, as in the dashboard's legends.
private func title(_ text: String, _ color: Color) -> some View {
    HStack(spacing: 8) {
        Rectangle().fill(color).frame(width: 8, height: 8)
        Text(text).font(.headline)
    }
}
