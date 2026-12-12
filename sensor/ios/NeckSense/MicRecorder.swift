import AVFoundation

/// Records from the AirPods microphone (the phone's if there are none) straight into memory: no audio file, nothing kept or sent.
final class MicRecorder {
    private let engine = AVAudioEngine()
    private let lock = NSLock()
    private var samples: [Double] = []
    private var sampleRate = 0.0
    private var peak = 0.0

    /// Loudest sample of the last buffer, 0...1, for the level bar.
    var level: Double { lock.lock(); defer { lock.unlock() }; return peak }

    static func allowed() async -> Bool {
        await withCheckedContinuation { c in
            AVAudioSession.sharedInstance().requestRecordPermission { c.resume(returning: $0) }
        }
    }

    /// Switch to the AirPods microphone. iOS needs a moment to change over, so do this before the first recording.
    func connect() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default, options: [.allowBluetooth, .defaultToSpeaker])
        try session.setActive(true)
        if let airPods = session.availableInputs?.first(where: { $0.portType == .bluetoothHFP }) {
            try session.setPreferredInput(airPods)
        }
    }

    /// Give the audio back to normal playback.
    func disconnect() {
        _ = finish()
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
    }

    func start() throws {
        let session = AVAudioSession.sharedInstance()
        engine.reset()
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        log("microphone: \(session.currentRoute.inputs.map { $0.portType.rawValue }) \(Int(format.sampleRate)) Hz, \(format.channelCount) ch")
        guard format.sampleRate > 0, format.channelCount > 0 else { throw CocoaError(.featureUnsupported) }
        lock.lock(); samples = []; peak = 0; sampleRate = format.sampleRate; lock.unlock()
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
            guard let self, let data = buffer.floatChannelData else { return }
            let chunk = (0..<Int(buffer.frameLength)).map { Double(data[0][$0]) }
            let loudest = chunk.reduce(0) { max($0, abs($1)) }
            self.lock.lock(); self.samples += chunk; self.peak = loudest; self.lock.unlock()
        }
        engine.prepare()
        try engine.start()
    }

    /// Stop and hand back what was recorded; nil if nothing arrived.
    func finish() -> (samples: [Double], sampleRate: Double)? {
        guard engine.isRunning else { return nil }
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        lock.lock(); defer { samples = []; lock.unlock() }
        log("microphone: \(samples.count) samples")
        return samples.isEmpty ? nil : (samples, sampleRate)
    }
}
