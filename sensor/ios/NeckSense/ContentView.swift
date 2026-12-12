import SwiftUI

struct ContentView: View {
    private enum Step: String { case idle, connecting, ready, moveIntro, moving, holdIntro, holding, voiceIntro, speaking, finished }

    @StateObject private var rec = MotionRecorder()
    @StateObject private var voice = VoiceGuide()
    @AppStorage("apiBase") private var apiBase = "http://192.168.1.10:8000"
    @AppStorage("patientCode") private var patientCode = ""  // from the doctor; empty = not connected
    @AppStorage("moveSeconds") private var seconds = 15.0
    private let holdSeconds = 20.0
    @State private var plane: TaskPlane = .pitch  // the movement being done: nod first, then turn
    @State private var step = Step.idle
    @State private var remaining = 0
    @State private var test: Task<Void, Never>?
    @State private var features: NeckFeatures?      // nod (up-down)
    @State private var turnFeatures: NeckFeatures?  // turn (left-right)
    @State private var sendStatus = ""
    @State private var rounds: [(syllable: String, result: Syllables.Result)] = []
    @State private var voiceStatus = ""
    @State private var mic = MicRecorder()
    private let syllableSeconds = 6.0
    @State private var micLevel = 0.0
    @State private var showSettings = false
    @State private var welcomed = false  // the welcome page, once per launch
    @State private var askingCode = false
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
                SettingsView(rec: rec, voice: voice, seconds: $seconds, apiBase: $apiBase, patientCode: $patientCode,
                             holdSeconds: holdSeconds)
            }
        }
        .overlay {
            if !welcomed {
                WelcomeView {
                    withAnimation(.easeInOut(duration: 0.3)) {
                        welcomed = true
                        askingCode = patientCode.isEmpty
                    }
                }
                .transition(.move(edge: .leading))
            } else if askingCode {
                CodeView(patientCode: $patientCode, apiBase: $apiBase) {
                    withAnimation(.easeInOut(duration: 0.3)) { askingCode = false }
                }
                .transition(.move(edge: .trailing))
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
                        .accessibilityLabel("Configuració")
                }
            }
            .padding(.horizontal, 20)
            .frame(height: 48)
            if running { progress }
            Rectangle().fill(Color.line).frame(height: 1)
        }
    }

    private var progress: some View {
        let stage = [Step.moveIntro, .moving].contains(step) ? (plane == .pitch ? 1 : 2)
            : [.holdIntro, .holding].contains(step) ? 3 : [.voiceIntro, .speaking].contains(step) ? 4 : 0
        return HStack(spacing: 0) {
            ForEach(Array(["Amunt-avall", "Costats", "Quiet", "Veu"].enumerated()), id: \.offset) { i, name in
                VStack(spacing: 6) {
                    Text(name).font(.subheadline.weight(stage == i + 1 ? .semibold : .regular))
                        .foregroundStyle(stage == i + 1 ? Color.ink : Color.dim)
                    Rectangle().fill(stage == i + 1 ? Color.red_ : Color.clear).frame(height: 2)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(stage == 0 ? "Preparant" : "Pas \(stage) de 4")
    }

    @ViewBuilder private var startScreen: some View {
        Companion(message: problem ?? voice.phrases.greeting, pose: problem == nil ? .idle : .error, large: true)
        VStack(spacing: 0) {
            numbered(1, "Cap amunt i avall", "\(Int(seconds)) s")
            numbered(2, "Cap a esquerra i dreta", "\(Int(seconds)) s")
            numbered(3, "Cap recte i quiet", "\(Int(holdSeconds)) s")
            numbered(4, "Digues pa, ta, ka", "3 × \(Int(syllableSeconds)) s")
        }
        if !sendStatus.isEmpty { Text(sendStatus).foregroundStyle(Color.red_) }
        footer
    }

    @ViewBuilder private var stepScreen: some View {
        // The voice test has no head to follow: only the guide, so the time and the microphone stay on screen.
        let voiceTest = step == .voiceIntro || step == .speaking
        if !voiceTest { ExerciseAnimation(movement: movement).frame(height: 220).panel() }
        if voiceTest {
            Companion(message: voice.text, speaking: voice.speaking, large: true, height: 170)
        } else if step == .connecting {
            Companion(message: rec.hint.isEmpty ? "Esperant els AirPods…" : rec.hint, pose: rec.hint.isEmpty ? .thinking : .error)
        } else {
            Companion(message: voice.text, speaking: voice.speaking)
        }
        if step == .speaking {
            Text(speakingSyllable).font(.system(size: 40, weight: .bold)).foregroundStyle(Color.blue_)
                .accessibilityLabel("Digues ara \(speakingSyllable)")
        }
        if step == .moving || step == .holding || step == .speaking {
            Countdown(remaining: remaining, total: Int(step == .moving ? seconds : step == .holding ? holdSeconds : syllableSeconds))
        }
        if step == .moving {
            Text(String(format: "El teu cap: %.0f°", plane == .pitch ? rec.live.pitch : rec.live.yaw))
                .font(.subheadline.monospacedDigit()).foregroundStyle(Color.dim)
        }
        if step == .holding {
            let upright = abs(rec.live.pitch) <= 10 && abs(rec.live.roll) <= 10
            Label(upright ? "Cap recte" : "Intenta mantenir el cap recte", systemImage: upright ? "checkmark.circle" : "exclamationmark.circle")
                .font(.title3.weight(.semibold)).foregroundStyle(upright ? Color.green_ : Color.red_)
        }
        if step == .speaking {
            MicLevel(level: min(micLevel * 3, 1))
        }
    }

    @ViewBuilder private var resultsScreen: some View {
        Companion(message: voice.speaking ? voice.text : voice.phrases.results, pose: resultsPose, speaking: voice.speaking, large: true)
        if let f = features {
            replay(.nod, f)
            NeckResults(title: "Amunt i avall", features: f, showHold: true)
        }
        if let f = turnFeatures {
            replay(.turn, f)
            NeckResults(title: "Esquerra i dreta", features: f, showHold: false)
        }
        if features != nil {
            Text("Les repeticions es construeixen amb la velocitat, la fluïdesa i la desviació mesurades, a càmera lenta.")
                .font(.footnote).foregroundStyle(Color.dim)
        }
        if !rounds.isEmpty { VoiceResults(rounds: rounds, rate: syllableRate) }
        if !voiceStatus.isEmpty { Text(voiceStatus).foregroundStyle(Color.red_) }
        if features != nil || turnFeatures != nil || syllableRate != nil {
            Button("Envia a ALS Compass") { Task { await send() } }.buttonStyle(BigButton())
            Text(patientCode.isEmpty ? "Sense codi de pacient: afegeix-lo a Configuració."
                 : "S'enviarà amb el codi \(patientCode.prefix(3)) \(patientCode.suffix(3)).")
                .font(.footnote).foregroundStyle(Color.dim)
        }
        if features != nil {
            ShareLink(item: rec.csv(), preview: SharePreview("necksense_raw.csv")) {
                Label("Exporta les dades (CSV)", systemImage: "square.and.arrow.up")
            }
            .buttonStyle(BigButton(filled: false))
        }
        if !sendStatus.isEmpty { Text(sendStatus) }
        footer
    }

    /// What is wrong, for the mascot to say on the welcome screen.
    private var problem: String? {
        if case .error(let message) = rec.state { return message }
        return voiceStatus.isEmpty ? nil : voiceStatus
    }

    private var resultsPose: DoctorPose {
        if sendStatus == "Enviant…" { return .thinking }
        if !voiceStatus.isEmpty || sendStatus.hasPrefix("No s'ha pogut") { return .error }
        return .celebrate
    }

    private func replay(_ movement: ExerciseAnimation.Movement, _ f: NeckFeatures) -> some View {
        ExerciseAnimation(movement: movement, features: f).frame(height: 210).panel()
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
        Text("Prototip de recerca, no és un producte sanitari.").font(.footnote).foregroundStyle(Color.dim)
    }

    /// The buttons that stay at the bottom of the screen.
    private var actions: some View {
        VStack(spacing: 10) {
            switch step {
            case .idle:
                Button("Comença la prova") { start() }.buttonStyle(BigButton())
                Button("Només la prova de veu") { startVoiceOnly() }.buttonStyle(BigButton(filled: false))
            case .finished:
                Button("Nova prova") { reset() }.buttonStyle(BigButton(filled: false))
            default:
                HStack(spacing: 10) {
                    Button { voice.repeatLast() } label: { Label("Repeteix", systemImage: "arrow.counterclockwise") }
                        .buttonStyle(BigButton(filled: false))
                        .disabled(voice.text.isEmpty || step == .speaking)  // it would be recorded
                    Button { voice.muted.toggle() } label: {
                        Label(voice.muted ? "Sense veu" : "Amb veu", systemImage: voice.muted ? "speaker.slash" : "speaker.wave.2")
                    }
                    .buttonStyle(BigButton(filled: false))
                }
                Button(features == nil ? "Atura la prova" : "Salta la veu i mira els resultats") { stop() }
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

    private var syllableIrregularity: Double? {
        let values = rounds.compactMap { $0.result.irregularity }
        return values.isEmpty ? nil : values.reduce(0, +) / Double(values.count)
    }

    private func reset() {
        step = .idle
        sendStatus = ""
        voiceStatus = ""
    }

    private func start() {
        plane = .pitch
        features = nil
        turnFeatures = nil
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
            turnFeatures = nil
            guard await MicRecorder.allowed() else {
                voiceStatus = "Falta permís de micròfon: Configuració → NeckSense → Micròfon."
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
            sendStatus = "Prova aturada: sense resultat."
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

        var windows: [TaskPlane: (from: Double, to: Double)] = [:]
        for movement in [TaskPlane.pitch, .yaw] {
            plane = movement
            step = .moveIntro
            rec.phaseLabel = "instruction"
            await voice.say(movement == .pitch ? voice.phrases.nod : voice.phrases.turn)
            guard !Task.isCancelled else { return }
            let from = rec.elapsed
            step = .moving
            rec.phaseLabel = movement == .pitch ? "movement_nod" : "movement_turn"
            guard await measure(seconds) else { return abort() }
            windows[movement] = (from, rec.elapsed)
        }

        step = .holdIntro
        rec.phaseLabel = "instruction"
        await voice.say(voice.phrases.hold)
        guard !Task.isCancelled else { return }
        let holdStart = rec.elapsed
        step = .holding
        rec.phaseLabel = "hold"
        guard await measure(holdSeconds) else { return abort() }

        rec.stop()
        let holding = rec.samples.filter { $0.t >= holdStart }
        func measured(_ movement: TaskPlane) -> NeckFeatures? {
            guard let w = windows[movement] else { return nil }
            let moving = rec.samples.filter { $0.t >= w.from && $0.t < w.to }
            let f = NeckMath.features(moving, hold: holding, plane: movement)
            log("\(movement.rawValue): movement \(moving.count) samples, hold \(holding.count) samples")
            if let f {
                log(String(format: "features %@: peak=%.1f smooth=%.2f offplane=%.2f hold=%.1f", movement.rawValue,
                           f.neck_peak_vel_dps, f.neck_smoothness, f.neck_offplane_ratio, f.hold_s))
            }
            return f
        }
        features = measured(.pitch)
        turnFeatures = measured(.yaw)
        if features == nil { sendStatus = "Gravació massa curta: cal acabar tots els passos." }
        plane = .pitch

        if micAllowed {
            guard await syllableTest() else { return }
        } else {
            voiceStatus = "Falta permís de micròfon: Configuració → NeckSense → Micròfon."
        }
        end(.finished)
        await voice.say(voice.phrases.done)
    }

    /// /pa/, /ta/, /ka/, 6 s each, the same rounds as the browser voice test. False if it was stopped.
    @MainActor private func syllableTest() async -> Bool {
        step = .voiceIntro
        do { try mic.connect() } catch {
            log("microphone error: \(error)")
            voiceStatus = "No es pot fer servir el micròfon: \(error.localizedDescription)"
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
                voiceStatus = "No s'ha pogut gravar: \(error.localizedDescription)"
                return true
            }
            step = .speaking
            for tenth in 0..<Int(syllableSeconds * 10) {
                remaining = Int(syllableSeconds) - tenth / 10
                micLevel = mic.level
                guard await pause(0.1) else { return false }
            }
            guard let audio = mic.finish() else { voiceStatus = "No s'ha gravat cap àudio."; return true }
            let loudest = audio.samples.reduce(0) { max($0, abs($1)) }
            // The browser test has no such check: near silence would otherwise be read as syllables.
            let result = loudest < 0.01 ? Syllables.Result(syllables: 0, rate: nil, irregularity: nil)
                : Syllables.features(audio.samples, sampleRate: audio.sampleRate)
            rounds.append((s, result))
            if loudest == 0 { voiceStatus = "El micròfon només ha enviat silenci. Comprova que Notes de veu grava so i reinicia l'iPhone." }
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
        sendStatus = "Prova interrompuda: sense resultat."
    }

    private func send() async {
        sendStatus = "Enviant…"
        do {
            var reading = SensorReading(nod: features, turn: turnFeatures,
                                        ddkRate: syllableRate, ddkIrregularity: syllableIrregularity)
            reading.code = patientCode.isEmpty ? nil : patientCode
            try await SensorClient.send(reading, baseURL: apiBase)
            sendStatus = "Enviat ✓"
        } catch is UnknownCode {
            sendStatus = "No s'ha pogut enviar: el codi ja no és vàlid. Canvia'l a Configuració."
        } catch {
            sendStatus = "No s'ha pogut enviar: \(error.localizedDescription). Comprova l'adreça i que l'API està en marxa."
        }
    }
}
