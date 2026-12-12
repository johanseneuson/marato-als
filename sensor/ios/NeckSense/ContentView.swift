import SwiftUI

struct ContentView: View {
    @StateObject private var rec = MotionRecorder()
    @AppStorage("apiBase") private var apiBase = "http://192.168.1.10:8000"
    @AppStorage("moveSeconds") private var seconds = 15.0
    private let holdSeconds = 20.0
    @State private var plane: TaskPlane = .pitch
    @State private var features: NeckFeatures?
    @State private var sendStatus = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Test") {
                    Picker("Movement", selection: $plane) {
                        ForEach(TaskPlane.allCases) { Text($0.label).tag($0) }
                    }
                    Stepper("Movement step: \(Int(seconds)) s, then hold \(Int(holdSeconds)) s", value: $seconds, in: 10...60, step: 5)
                    Text(instructions).font(.footnote).foregroundStyle(.secondary)
                }

                Section("AirPods") {
                    LabeledContent("Head motion", value: rec.available ? "available" : "not available")
                    LabeledContent("Connected", value: rec.connected ? "yes" : (rec.state == .waitingForAirPods ? "waiting… put both AirPods in" : "press Start test"))
                    LabeledContent("Motion permission", value: rec.permission)
                    LabeledContent("Samples", value: "\(rec.samples.count)")
                    if rec.state == .waitingForAirPods && !rec.hint.isEmpty {
                        Text(rec.hint).font(.footnote).foregroundStyle(.orange)
                    }
                    LabeledContent("Pitch / Yaw / Roll",
                                   value: String(format: "%.0f° / %.0f° / %.0f°", rec.live.pitch, rec.live.yaw, rec.live.roll))
                    if rec.state == .recording {
                        ProgressView(value: min(rec.elapsed / (seconds + holdSeconds), 1)) {
                            Text("Recording… \(Int(rec.elapsed)) s")
                        }
                        Text(rec.elapsed < seconds
                             ? (plane == .pitch ? "Step 1: nod down and up" : "Step 1: turn left and right")
                             : "Step 2: hold your head upright and read aloud").font(.headline)
                    }
                    if case .error(let msg) = rec.state { Text(msg).foregroundStyle(.red) }
                }

                Section {
                    if rec.state == .recording || rec.state == .waitingForAirPods {
                        Button("Stop", role: .destructive) { rec.stop(); compute() }
                    } else {
                        Button("Start test (sit still, look ahead)") {
                            features = nil; sendStatus = ""
                            rec.start(seconds: seconds + holdSeconds)
                        }
                    }
                }

                if features == nil && !sendStatus.isEmpty {
                    Section { Text(sendStatus).font(.footnote) }
                }

                if let f = features {
                    Section("Features") {
                        LabeledContent("Peak velocity", value: String(format: "%.1f °/s", f.neck_peak_vel_dps))
                        LabeledContent("Smoothness (LDLJ)", value: String(format: "%.2f", f.neck_smoothness))
                        LabeledContent("Off-plane ratio", value: String(format: "%.2f", f.neck_offplane_ratio))
                        LabeledContent("Held upright", value: String(format: "%.1f s", f.hold_s))
                        Button("Send to ALS Compass") { Task { await send(f) } }
                        if !sendStatus.isEmpty { Text(sendStatus).font(.footnote) }
                        ShareLink(item: rec.csv(), preview: SharePreview("necksense_raw.csv")) {
                            Label("Export raw samples (CSV)", systemImage: "square.and.arrow.up")
                        }
                    }
                }

                Section("Server") {
                    TextField("API base URL", text: $apiBase)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Text("The laptop running the API, same Wi-Fi. Research prototype, not a medical device.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("NeckSense")
            .onChange(of: rec.state) { s in if s == .done { compute() } }
        }
    }

    private var instructions: String {
        plane == .pitch
            ? "Sit upright. First nod down and up, as far and as fast as is comfortable; then hold your head upright and read aloud."
            : "Sit upright. First turn your head left and right, as far and as fast as is comfortable; then hold it upright and read aloud."
    }

    private func compute() {
        features = NeckMath.features(rec.samples.filter { $0.t < seconds },
                                     hold: rec.samples.filter { $0.t >= seconds }, plane: plane)
        if features == nil && !rec.samples.isEmpty { sendStatus = "Recording too short: finish both steps." }
    }

    private func send(_ f: NeckFeatures) async {
        sendStatus = "Sending…"
        do {
            try await SensorClient.send(f, baseURL: apiBase)
            sendStatus = "Sent ✓"
        } catch {
            sendStatus = "Failed: \(error.localizedDescription). Check the URL and that the API is running."
        }
    }
}
