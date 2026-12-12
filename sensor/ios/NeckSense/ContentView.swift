import SwiftUI

struct ContentView: View {
    private enum Step: String { case idle, connecting, ready, moveIntro, moving, holdIntro, holding, finished }

    @StateObject private var rec = MotionRecorder()
    @StateObject private var voice = VoiceGuide()
    @AppStorage("apiBase") private var apiBase = "http://192.168.1.10:8000"
    @AppStorage("moveSeconds") private var seconds = 15.0
    private let holdSeconds = 20.0
    @State private var plane: TaskPlane = .pitch
    @State private var step = Step.idle
    @State private var remaining = 0
    @State private var test: Task<Void, Never>?
    @State private var features: NeckFeatures?
    @State private var sendStatus = ""

    private var running: Bool { step != .idle && step != .finished }

    var body: some View {
        NavigationStack {
            Form {
                Section("Test") {
                    ExerciseAnimation(movement: movement).frame(maxWidth: .infinity)
                    if !voice.text.isEmpty { Text(voice.text).font(.title3.weight(.semibold)) }
                    if step == .moving || step == .holding {
                        Text("\(remaining) s").font(.system(size: 44, weight: .bold).monospacedDigit())
                            .frame(maxWidth: .infinity)
                    }
                    if step == .connecting { Text("Waiting for the AirPods…").foregroundStyle(.secondary) }
                    if voice.usesFallback {
                        Text("No Catalan voice on this phone: using Spanish.").font(.footnote).foregroundStyle(.orange)
                    }
                    HStack {
                        Button { voice.muted.toggle() } label: {
                            Label(voice.muted ? "Voice off" : "Voice on", systemImage: voice.muted ? "speaker.slash" : "speaker.wave.2")
                        }
                        Spacer()
                        Button { voice.repeatLast() } label: { Label("Repeat", systemImage: "arrow.counterclockwise") }
                            .disabled(voice.text.isEmpty)
                    }
                    .buttonStyle(.borderless)
                }

                Section {
                    if running {
                        Button("Stop", role: .destructive) { stop() }
                    } else {
                        Button("Start test (sit still, look ahead)") { start() }
                    }
                }

                if !running {
                    Section("Settings") {
                        Picker("Movement", selection: $plane) {
                            ForEach(TaskPlane.allCases) { Text($0.label).tag($0) }
                        }
                        Stepper("Movement step: \(Int(seconds)) s, then hold \(Int(holdSeconds)) s", value: $seconds, in: 10...60, step: 5)
                    }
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
                    if case .error(let msg) = rec.state { Text(msg).foregroundStyle(.red) }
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
        }
    }

    private var movement: ExerciseAnimation.Movement {
        if step == .holdIntro || step == .holding { return .hold }
        return plane == .pitch ? .nod : .turn
    }

    private func start() {
        features = nil
        sendStatus = ""
        step = .connecting
        UIApplication.shared.isIdleTimerDisabled = true  // the screen must not lock during the test
        test = Task { @MainActor in await run() }
    }

    private func stop() {
        test?.cancel()
        voice.stop()
        rec.stop()
        end(.idle)
        sendStatus = "Test stopped: no result."
    }

    private func end(_ to: Step) {
        step = to
        UIApplication.shared.isIdleTimerDisabled = false
    }

    /// The guided test. Each measurement window starts only after its spoken instruction has finished.
    @MainActor private func run() async {
        rec.start(seconds: 600)
        while rec.state == .waitingForAirPods { if await pause(0.1) == false { return } }
        guard rec.state == .recording else { return end(.idle) }

        step = .ready
        await voice.say(voice.phrases.ready)
        guard await pause(1) else { return abort() }
        rec.zero()

        step = .moveIntro
        rec.phaseLabel = "instruction"
        await voice.say(plane == .pitch ? voice.phrases.nod : voice.phrases.turn)
        guard !Task.isCancelled else { return }
        let moveStart = rec.elapsed
        step = .moving
        rec.phaseLabel = "movement"
        guard await measure(seconds) else { return abort() }
        let moveEnd = rec.elapsed

        step = .holdIntro
        rec.phaseLabel = "instruction"
        await voice.say(voice.phrases.holdAndRepeat)
        guard !Task.isCancelled else { return }
        let holdStart = rec.elapsed
        step = .holding
        rec.phaseLabel = "hold"
        guard await measure(holdSeconds) else { return abort() }

        rec.stop()
        let moving = rec.samples.filter { $0.t >= moveStart && $0.t < moveEnd }
        let holding = rec.samples.filter { $0.t >= holdStart }
        features = NeckMath.features(moving, hold: holding, plane: plane)
        log("windows: movement \(moving.count) samples, hold \(holding.count) samples")
        if let f = features {
            log(String(format: "features: peak=%.1f smooth=%.2f offplane=%.2f hold=%.1f",
                       f.neck_peak_vel_dps, f.neck_smoothness, f.neck_offplane_ratio, f.hold_s))
        } else {
            sendStatus = "Recording too short: finish both steps."
        }
        end(.finished)
        await voice.say(voice.phrases.done)
    }

    /// False if the test was stopped (the caller must not touch anything else).
    private func pause(_ s: Double) async -> Bool {
        (try? await Task.sleep(nanoseconds: UInt64(s * 1e9))) != nil
    }

    /// Count down a measurement window. False if it was stopped or the AirPods dropped.
    private func measure(_ total: Double) async -> Bool {
        for left in stride(from: Int(total), to: 0, by: -1) {
            remaining = left
            guard await pause(1), rec.state == .recording else { return false }
        }
        return true
    }

    /// The AirPods stopped sending (the recorder shows why). A pressed Stop has already cleaned up.
    private func abort() {
        guard !Task.isCancelled else { return }
        voice.stop()
        rec.stop()
        end(.idle)
        sendStatus = "Test interrupted: no result."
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
