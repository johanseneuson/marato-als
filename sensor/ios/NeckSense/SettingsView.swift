import SwiftUI

/// Everything the team needs and the patient does not.
struct SettingsView: View {
    @ObservedObject var rec: MotionRecorder
    @ObservedObject var voice: VoiceGuide
    @Binding var seconds: Double
    @Binding var apiBase: String
    @Binding var patientCode: String
    let holdSeconds: Double
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Prova") {
                    Stepper("Cada moviment: \(Int(seconds)) s (després quiet \(Int(holdSeconds)) s)", value: $seconds, in: 10...60, step: 5)
                    Toggle("Instruccions amb veu", isOn: Binding(get: { !voice.muted }, set: { voice.muted = !$0 }))
                    if voice.usesFallback {
                        Text("Aquest telèfon no té veu en català: es fa servir el castellà.").font(.footnote)
                    }
                }

                Section("Pacient") {
                    TextField("Codi de 6 xifres", text: $patientCode)
                        .keyboardType(.numberPad)
                        .onChange(of: patientCode) { value in patientCode = String(value.filter(\.isNumber).prefix(6)) }
                    Text("El codi que dona el metge. No conté cap dada personal.").font(.footnote).foregroundStyle(.secondary)
                }

                Section("Servidor") {
                    TextField("Adreça de l'API", text: $apiBase)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Text("L'ordinador que fa córrer l'API, a la mateixa Wi-Fi.").font(.footnote).foregroundStyle(.secondary)
                }

                Section("AirPods") {
                    LabeledContent("Moviment del cap", value: rec.available ? "disponible" : "no disponible")
                    LabeledContent("Permís de moviment", value: rec.permission)
                    LabeledContent("Mostres de l'última prova", value: "\(rec.samples.count)")
                    LabeledContent("Pitch / yaw / roll",
                                   value: String(format: "%.0f° / %.0f° / %.0f°", rec.live.pitch, rec.live.yaw, rec.live.roll))
                    NavigationLink("Mesures de fons i bateria (equip)") { SpikeView() }
                }

                Section("Crèdits") {
                    Text("Veu de les instruccions generada amb IA (Google Gemini).").font(.footnote).foregroundStyle(.secondary)
                    Text("3D head scan by Lee Perry-Smith (Infinite-Realities), CC BY 3.0, with AirPods and a neck rig added. Based on a work at triplegangers.com.")
                        .font(.footnote)
                }
            }
            .navigationTitle("Configuració")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Fet") { dismiss() } }
        }
    }
}
