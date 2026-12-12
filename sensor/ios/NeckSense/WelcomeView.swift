import SwiftUI

/// The first page: the guide says hello, and what to have ready.
struct WelcomeView: View {
    let onStart: () -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                VStack(spacing: 2) {
                    Text("NeckSense").font(.largeTitle.weight(.bold))
                    Text("ALS Compass").font(.headline).foregroundStyle(Color.dim)
                }
                Companion(message: "Hola! Soc el teu acompanyant.", pose: .hello, large: true)
                Text("Una prova curta del coll i de la veu amb els teus AirPods. Dura uns dos minuts.")
                    .multilineTextAlignment(.center)
                VStack(spacing: 0) {
                    ready("airpodspro", "Posa't els dos AirPods")
                    ready("figure.seated.side", "Seu amb l'esquena recta")
                    ready("speaker.wave.2", "Apuja el volum")
                }
                Text("Prototip de recerca, no és un producte sanitari.").font(.footnote).foregroundStyle(Color.dim)
            }
            .padding(20)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            Button("Endavant", action: onStart)
                .buttonStyle(BigButton())
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
                .background(Color.white)
        }
        .background(Color.white.ignoresSafeArea())
        .foregroundStyle(Color.ink)
    }

    private func ready(_ icon: String, _ text: String) -> some View {
        VStack(spacing: 0) {
            Rectangle().fill(Color.line).frame(height: 1)
            HStack(spacing: 14) {
                Image(systemName: icon).font(.title3).foregroundStyle(Color.blue_).frame(width: 30)
                Text(text)
                Spacer()
            }
            .padding(.vertical, 12)
        }
        .accessibilityElement(children: .combine)
    }
}
