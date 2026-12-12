import SwiftUI

struct ContentView: View {
    private enum Step: String { case idle, connecting, ready, moveIntro, moving, holdIntro, holding, voiceIntro, speaking, finished }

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
    @State private var rounds: [(syllable: String, result: Syllables.Result)] = []
    @State private var voiceStatus = ""
    @State private var mic = MicRecorder()
    private let syllableSeconds = 6.0
    @State private var micLevel = 0.0

    private var running: Bool { step != .idle && step != .finished }

    var body: some View {
        NavigationStack {
            Form {
                Section("Test") {
                    ExerciseAnimation(movement: movement).frame(maxWidth: .infinity)
                    if !voice.text.isEmpty { Text(voice.text).font(.title3.weight(.semibold)) }
                    if step == .speaking {
                        Text("Speak now").font(.headline).foregroundStyle(.red).frame(maxWidth: .infinity)
                        ProgressView(value: min(micLevel * 3, 1)) { Text("Microphone level").font(.caption) }
                    }
                    if step == .moving || step == .holding || step == .speaking {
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
                            .disabled(voice.text.isEmpty || step == .speaking)  // it would be recorded
                    }
                    .buttonStyle(.borderless)
                }

                Section {
                    if running {
                        Button("Stop", role: .destructive) { stop() }
                    } else {
                        Button("Start test (sit still, look ahead)") { start() }
                        Button("Voice test only (pa-ta-ka)") { startVoiceOnly() }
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

                if !rounds.isEmpty || !voiceStatus.isEmpty {
                    Section("Voice: pa-ta-ka") {
                        ForEach(rounds, id: \.syllable) { round in
                            LabeledContent("/\(round.syllable)/, \(round.result.syllables) heard",
                                           value: round.result.rate.map { String(format: "%.2f /s", $0) } ?? "too few")
                        }
                        if let rate = syllableRate {
                            LabeledContent("Syllable rate", value: String(format: "%.2f /s", rate)).font(.headline)
                            ForEach(Syllables.reference, id: \.group) { r in
                                LabeledContent(r.group, value: String(format: "%.1f (%.1f–%.1f)", r.median, r.q25, r.q75))
                                    .font(.footnote)
                            }
                            Text("Real VOC-ALS recordings, median (middle half). Italian, one phone (not AirPods), apparently paced, so faster is expected here. Indicative only, not a diagnosis; not used by the forecast.")
                                .font(.footnote).foregroundStyle(.secondary)
                        }
                        if !voiceStatus.isEmpty { Text(voiceStatus).font(.footnote) }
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
        if [.holdIntro, .holding, .voiceIntro, .speaking].contains(step) { return .hold }
        return plane == .pitch ? .nod : .turn
    }

    private var syllableRate: Double? {
        let rates = rounds.compactMap { $0.result.rate }
        return rates.isEmpty ? nil : rates.reduce(0, +) / Double(rates.count)
    }

    private func start() {
        features = nil
        rounds = []
        voiceStatus = ""
        sendStatus = ""
        step = .connecting
        UIApplication.shared.isIdleTimerDisabled = true  // the screen must not lock during the test
        test = Task { @MainActor in await run() }
    }

    private func startVoiceOnly() {
        rounds = []
        voiceStatus = ""
        sendStatus = ""
        step = .voiceIntro
        UIApplication.shared.isIdleTimerDisabled = true
        test = Task { @MainActor in
            guard await MicRecorder.allowed() else {
                voiceStatus = "Microphone not allowed: Settings → NeckSense → Microphone."
                return end(.idle)
            }
            guard await syllableTest() else { return }
            end(.finished)
            await voice.say(voice.phrases.done)
        }
    }

    private func stop() {
        test?.cancel()
        mic.disconnect()  // drops any half recording
        voice.stop()
        rec.stop()
        end(.idle)
        sendStatus = features == nil ? "Test stopped: no result." : ""
    }

    private func end(_ to: Step) {
        step = to
        UIApplication.shared.isIdleTimerDisabled = false
    }

    /// The guided test. Each measurement window starts only after its spoken instruction has finished.
    @MainActor private func run() async {
        let micAllowed = await MicRecorder.allowed()  // asked first, so the prompt never interrupts a step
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
        await voice.say(voice.phrases.hold)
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

        if micAllowed {
            guard await syllableTest() else { return }
        } else {
            voiceStatus = "Microphone not allowed: Settings → NeckSense → Microphone."
        }
        end(.finished)
        await voice.say(voice.phrases.done)
    }

    /// /pa/, /ta/, /ka/, 6 s each, the same rounds as the browser voice test. False if it was stopped.
    @MainActor private func syllableTest() async -> Bool {
        step = .voiceIntro
        do { try mic.connect() } catch {
            log("microphone error: \(error)")
            voiceStatus = "Could not use the microphone: \(error.localizedDescription)"
            return true
        }
        defer { if !Task.isCancelled { mic.disconnect() } }
        await voice.say(voice.phrases.voiceIntro)
        for s in ["pa", "ta", "ka"] {
            guard !Task.isCancelled else { return false }
            step = .voiceIntro
            await voice.say(voice.phrases.syllable(s))
            guard !Task.isCancelled, await pause(0.3) else { return false }  // let the voice die away
            do { try mic.start() } catch {
                log("microphone error: \(error)")
                voiceStatus = "Could not record: \(error.localizedDescription)"
                return true
            }
            step = .speaking
            for tenth in 0..<Int(syllableSeconds * 10) {
                remaining = Int(syllableSeconds) - tenth / 10
                micLevel = mic.level
                guard await pause(0.1) else { return false }
            }
            guard let audio = mic.finish() else { voiceStatus = "No audio recorded."; return true }
            let loudest = audio.samples.reduce(0) { max($0, abs($1)) }
            // The browser test has no such check: near silence would otherwise be read as syllables.
            let result = loudest < 0.01 ? Syllables.Result(syllables: 0, rate: nil, irregularity: nil)
                : Syllables.features(audio.samples, sampleRate: audio.sampleRate)
            rounds.append((s, result))
            if loudest == 0 { voiceStatus = "The microphone sent only silence. Check that Voice Memos records sound, then restart the iPhone." }
            log(String(format: "syllables /%@/: %d heard, rate %.2f, loudest %.5f", s, result.syllables, result.rate ?? -1, loudest))
        }
        return true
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
