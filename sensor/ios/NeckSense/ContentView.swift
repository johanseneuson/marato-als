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
    @State private var showSettings = false
    @State private var speakingSyllable = ""

    private var running: Bool { step != .idle && step != .finished }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                topBar
                ScrollView {
                    VStack(spacing: 16) {
                        switch step {
                        case .idle: startScreen
                        case .finished: resultsScreen
                        default: stepScreen
                        }
                    }
                    .padding(20)
                    .frame(maxWidth: 560)
                    .frame(maxWidth: .infinity)
                }
            }
            .background(Color.white.ignoresSafeArea())
            .foregroundStyle(Color.ink)
            .safeAreaInset(edge: .bottom) { actions }
            .toolbar(.hidden, for: .navigationBar)
            .sheet(isPresented: $showSettings) {
                SettingsView(rec: rec, voice: voice, plane: $plane, seconds: $seconds, apiBase: $apiBase, holdSeconds: holdSeconds)
            }
        }
        .tint(.blue_)
        .preferredColorScheme(.light)  // the dashboard is light only
    }

    // MARK: screens

    /// Wordmark and context on one row, the steps as tabs below while the test runs.
    private var topBar: some View {
        VStack(spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("NeckSense").font(.headline)
                Text("ALS Compass").font(.subheadline).foregroundStyle(Color.dim)
                Spacer()
                if !running {
                    Button { showSettings = true } label: { Image(systemName: "gearshape").foregroundStyle(Color.ink) }
                        .accessibilityLabel("Settings")
                }
            }
            .padding(.horizontal, 20)
            .frame(height: 48)
            if running { progress }
            Rectangle().fill(Color.line).frame(height: 1)
        }
    }

    private var progress: some View {
        let stage = [Step.moveIntro, .moving].contains(step) ? 1 : [.holdIntro, .holding].contains(step) ? 2
            : [.voiceIntro, .speaking].contains(step) ? 3 : 0
        return HStack(spacing: 0) {
            ForEach(Array(["Movement", "Hold", "Voice"].enumerated()), id: \.offset) { i, name in
                VStack(spacing: 6) {
                    Text(name).font(.subheadline.weight(stage == i + 1 ? .semibold : .regular))
                        .foregroundStyle(stage == i + 1 ? Color.ink : Color.dim)
                    Rectangle().fill(stage == i + 1 ? Color.red_ : Color.clear).frame(height: 2)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(stage == 0 ? "Getting ready" : "Step \(stage) of 3")
    }

    @ViewBuilder private var startScreen: some View {
        ExerciseAnimation(movement: movement).frame(height: 230).panel()
        Companion(message: voice.phrases.greeting)
        VStack(spacing: 0) {
            numbered(1, plane == .pitch ? "Nod down and up" : "Turn left and right", "\(Int(seconds)) s")
            numbered(2, "Hold your head upright", "\(Int(holdSeconds)) s")
            numbered(3, "Say pa, ta, ka", "3 × \(Int(syllableSeconds)) s")
        }
        if case .error(let message) = rec.state { Text(message).foregroundStyle(Color.red_) }
        if !sendStatus.isEmpty { Text(sendStatus).foregroundStyle(Color.red_) }
        if !voiceStatus.isEmpty { Text(voiceStatus).foregroundStyle(Color.red_) }
        footer
    }

    @ViewBuilder private var stepScreen: some View {
        ExerciseAnimation(movement: movement).frame(height: 250).panel()
        if step == .connecting {
            Companion(message: rec.hint.isEmpty ? "Waiting for the AirPods…" : rec.hint)
        } else {
            Companion(message: voice.text, speaking: voice.speaking)
        }
        if step == .speaking {
            Text(speakingSyllable).font(.system(size: 40, weight: .bold)).foregroundStyle(Color.blue_)
                .accessibilityLabel("Say \(speakingSyllable) now")
        }
        if step == .moving || step == .holding || step == .speaking {
            Countdown(remaining: remaining, total: Int(step == .moving ? seconds : step == .holding ? holdSeconds : syllableSeconds))
        }
        if step == .moving {
            Text(String(format: "Your head: %.0f°", plane == .pitch ? rec.live.pitch : rec.live.yaw))
                .font(.subheadline.monospacedDigit()).foregroundStyle(Color.dim)
        }
        if step == .holding {
            let upright = abs(rec.live.pitch) <= 10 && abs(rec.live.roll) <= 10
            Label(upright ? "Upright" : "Lift your head back", systemImage: upright ? "checkmark.circle" : "arrow.up.circle")
                .font(.title3.weight(.semibold)).foregroundStyle(upright ? Color.green_ : Color.red_)
        }
        if step == .speaking {
            ProgressView(value: min(micLevel * 3, 1)) { Text("Microphone level").font(.footnote).foregroundStyle(Color.dim) }
        }
    }

    @ViewBuilder private var resultsScreen: some View {
        Companion(message: voice.phrases.results)
        if let f = features {
            ExerciseAnimation(movement: plane == .pitch ? .nod : .turn, features: f).frame(height: 230).panel()
            Text("Replay built from your speed, smoothness and off-plane values, in slow motion.")
                .font(.footnote).foregroundStyle(Color.dim)
            NeckResults(features: f)
        }
        if !rounds.isEmpty { VoiceResults(rounds: rounds, rate: syllableRate) }
        if !voiceStatus.isEmpty { Text(voiceStatus).foregroundStyle(Color.red_) }
        if let f = features {
            Button("Send to ALS Compass") { Task { await send(f) } }.buttonStyle(BigButton())
            ShareLink(item: rec.csv(), preview: SharePreview("necksense_raw.csv")) {
                Label("Export raw samples (CSV)", systemImage: "square.and.arrow.up")
            }
            .buttonStyle(BigButton(filled: false))
        }
        if !sendStatus.isEmpty { Text(sendStatus) }
        footer
    }

    private func numbered(_ n: Int, _ title: String, _ detail: String) -> some View {
        VStack(spacing: 0) {
            Rectangle().fill(Color.line).frame(height: 1)
            HStack(spacing: 14) {
                Text("0\(n)").font(.subheadline.monospacedDigit()).foregroundStyle(Color.blue_)
                Text(title)
                Spacer()
                Text(detail).font(.subheadline.monospacedDigit()).foregroundStyle(Color.dim)
            }
            .padding(.vertical, 12)
        }
        .accessibilityElement(children: .combine)
    }

    private var footer: some View {
        Text("Research prototype, not a medical device.").font(.footnote).foregroundStyle(Color.dim)
    }

    /// The buttons that stay at the bottom of the screen.
    private var actions: some View {
        VStack(spacing: 10) {
            switch step {
            case .idle:
                Button("Start test") { start() }.buttonStyle(BigButton())
                Button("Voice test only") { startVoiceOnly() }.buttonStyle(BigButton(filled: false))
            case .finished:
                Button("New test") { reset() }.buttonStyle(BigButton(filled: false))
            default:
                HStack(spacing: 10) {
                    Button { voice.repeatLast() } label: { Label("Repeat", systemImage: "arrow.counterclockwise") }
                        .buttonStyle(BigButton(filled: false))
                        .disabled(voice.text.isEmpty || step == .speaking)  // it would be recorded
                    Button { voice.muted.toggle() } label: {
                        Label(voice.muted ? "Voice off" : "Voice on", systemImage: voice.muted ? "speaker.slash" : "speaker.wave.2")
                    }
                    .buttonStyle(BigButton(filled: false))
                }
                Button(features == nil ? "Stop test" : "Skip voice and see results") { stop() }
                    .font(.body.weight(.semibold)).foregroundStyle(Color.red_).frame(minHeight: 44)
            }
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 12)
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
        .background(Color.white)
    }

    private var movement: ExerciseAnimation.Movement {
        if [.holdIntro, .holding, .voiceIntro, .speaking].contains(step) { return .hold }
        return plane == .pitch ? .nod : .turn
    }

    private var syllableRate: Double? {
        let rates = rounds.compactMap { $0.result.rate }
        return rates.isEmpty ? nil : rates.reduce(0, +) / Double(rates.count)
    }

    private func reset() {
        step = .idle
        sendStatus = ""
        voiceStatus = ""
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
            features = nil
            guard await MicRecorder.allowed() else {
                voiceStatus = "Microphone not allowed: Settings → NeckSense → Microphone."
                return end(.idle)
            }
            guard await syllableTest() else { return }
            end(.finished)
            await voice.say(voice.phrases.done)
        }
    }

    /// Stop button. Whatever was measured before is kept and shown.
    private func stop() {
        test?.cancel()
        mic.disconnect()  // drops any half recording
        voice.stop()
        rec.stop()
        if features != nil || !rounds.isEmpty {
            end(.finished)
        } else {
            end(.idle)
            sendStatus = "Test stopped: no result."
        }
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
            speakingSyllable = "\(s) \(s) \(s)"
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
