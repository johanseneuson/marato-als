import SwiftUI

/// Everything the team needs and the patient does not.
struct SettingsView: View {
    @ObservedObject var rec: MotionRecorder
    @ObservedObject var voice: VoiceGuide
    @Binding var plane: TaskPlane
    @Binding var seconds: Double
    @Binding var apiBase: String
    let holdSeconds: Double
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Test") {
                    Picker("Movement", selection: $plane) {
                        ForEach(TaskPlane.allCases) { Text($0.label).tag($0) }
                    }
                    Stepper("Movement: \(Int(seconds)) s (then hold \(Int(holdSeconds)) s)", value: $seconds, in: 10...60, step: 5)
                    Toggle("Spoken instructions", isOn: Binding(get: { !voice.muted }, set: { voice.muted = !$0 }))
                    if voice.usesFallback {
                        Text("No Catalan voice on this phone: using Spanish.").font(.footnote)
                    }
                }

                Section("Server") {
                    TextField("API base URL", text: $apiBase)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Text("The laptop running the API, on the same Wi-Fi.").font(.footnote).foregroundStyle(.secondary)
                }

                Section("AirPods") {
                    LabeledContent("Head motion", value: rec.available ? "available" : "not available")
                    LabeledContent("Motion permission", value: rec.permission)
                    LabeledContent("Samples in last test", value: "\(rec.samples.count)")
                    LabeledContent("Pitch / yaw / roll",
                                   value: String(format: "%.0f° / %.0f° / %.0f°", rec.live.pitch, rec.live.yaw, rec.live.roll))
                    NavigationLink("Background and battery measurements") { SpikeView() }
                }

                Section("Credits") {
                    Text("3D head scan by Lee Perry-Smith (Infinite-Realities), CC BY 3.0, with AirPods and a neck rig added. Based on a work at triplegangers.com.")
                        .font(.footnote)
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }
    }
}
