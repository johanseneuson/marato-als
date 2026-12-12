import SwiftUI

typealias SyllableRound = (syllable: String, result: Syllables.Result)

/// The neck measurements of one movement. Those of the up-down one are what is sent to the dashboard.
struct NeckResults: View {
    let title: String
    let features: NeckFeatures
    let showHold: Bool

    var body: some View {
        Card {
            heading(title, .blue_)
            row("Velocitat màxima", String(format: "%.0f °/s", features.neck_peak_vel_dps), "Percentil 95 de la velocitat del cap")
            Rectangle().fill(Color.line).frame(height: 1)
            row("Fluïdesa", String(format: "%.1f", features.neck_smoothness), "Com més a prop de 0, més fluid (jerk adimensional, log)")
            Rectangle().fill(Color.line).frame(height: 1)
            row("Desviació de l'eix", String(format: "%.2f", features.neck_offplane_ratio), "0 vol dir només en la direcció demanada")
            if showHold {
                Rectangle().fill(Color.line).frame(height: 1)
                row("Cap aguantat", String(format: "%.1f s", features.hold_s), "Temps seguit a menys de 10° de la posició inicial")
            }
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
            heading("Veu: pa, ta, ka", .red_)
            ForEach(rounds, id: \.syllable) { round in
                HStack {
                    Text("/\(round.syllable)/")
                    Text("\(round.result.syllables) detectades").font(.footnote).foregroundStyle(.secondary)
                    Spacer()
                    Text(round.result.rate.map { String(format: "%.2f /s", $0) } ?? "massa poques").monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
            if let rate {
                Rectangle().fill(Color.line).frame(height: 1)
                HStack(alignment: .firstTextBaseline) {
                    Text("Síl·labes per segon")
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
                Text("Línia blava: aquesta prova. Gris: mediana i meitat central en gravacions reals de VOC-ALS (italià, un sol telèfon, sembla que amb ritme marcat, així que aquí s'esperen valors més alts). Només orientatiu, no és un diagnòstic ni entra al pronòstic.")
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
private func heading(_ text: String, _ color: Color) -> some View {
    HStack(spacing: 8) {
        Rectangle().fill(color).frame(width: 8, height: 8)
        Text(text).font(.headline)
    }
}
