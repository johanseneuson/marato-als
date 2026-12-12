import SwiftUI

/// The 6-digit code the doctor gave, so each test reaches the right patient page. It holds no personal data.
/// There is no way past this screen without a code the server accepts.
struct CodeView: View {
    @Binding var patientCode: String
    @Binding var apiBase: String
    let onDone: () -> Void
    let onBack: () -> Void

    @State private var typed = ""
    @State private var problem = ""
    @State private var checking = false
    @FocusState private var focused: Bool

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                Companion(message: problem.isEmpty ? "Escriu el codi que t'ha donat el metge." : problem,
                          pose: problem.isEmpty ? .idle : .error, large: true)
                TextField("000000", text: $typed)
                    .keyboardType(.numberPad)
                    .multilineTextAlignment(.center)
                    .font(.system(size: 40, weight: .bold).monospacedDigit())
                    .focused($focused)
                    .padding(.vertical, 12)
                    .panel()
                    .accessibilityLabel("Codi del pacient, sis xifres")
                    .onChange(of: typed) { value in
                        typed = String(value.filter(\.isNumber).prefix(6))
                        problem = ""
                    }
                DisclosureGroup("Adreça del servidor") {
                    TextField("Adreça de l'API", text: $apiBase)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .padding(10)
                        .panel()
                }
                .font(.footnote).foregroundStyle(Color.dim)
            }
            .padding(20)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 8) {
                Button(checking ? "Comprovant…" : "Connecta") { Task { await connect() } }
                    .buttonStyle(BigButton())
                    .disabled(typed.count != 6 || checking)
                    .opacity(typed.count == 6 ? 1 : 0.4)
                Button("Enrere", action: onBack).buttonStyle(BigButton(filled: false))
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
            .background(Color.white)
        }
        .background(Color.white.ignoresSafeArea())
        .foregroundStyle(Color.ink)
        .onAppear { focused = true }
    }

    private func connect() async {
        checking = true
        defer { checking = false }
        do {
            try await SensorClient.link(code: typed, baseURL: apiBase)
            patientCode = typed
            focused = false
            onDone()
        } catch is UnknownCode {
            problem = "Aquest codi no existeix. Torna'l a mirar."
        } catch {
            problem = "No arribo al servidor. Comprova l'adreça i la connexió."
        }
    }
}
