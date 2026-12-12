import AVFoundation

/// Records a few seconds from the iPhone's own microphone and returns the samples. The file is deleted at once:
/// no audio is kept or sent anywhere.
final class MicRecorder {
    private var recorder: AVAudioRecorder?
    private let url = FileManager.default.temporaryDirectory.appendingPathComponent("syllables.caf")

    static func allowed() async -> Bool {
        await withCheckedContinuation { c in
            AVAudioSession.sharedInstance().requestRecordPermission { c.resume(returning: $0) }
        }
    }

    func start() throws {
        let session = AVAudioSession.sharedInstance()
        // A2DP only: the AirPods keep playing, and the microphone stays the phone's (not the AirPods').
        try session.setCategory(.playAndRecord, mode: .measurement, options: [.allowBluetoothA2DP, .defaultToSpeaker])
        try session.setActive(true)
        let r = try AVAudioRecorder(url: url, settings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 16_000, AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
        ])
        guard r.record() else { throw CocoaError(.fileWriteUnknown) }
        recorder = r
    }

    /// Stop and hand back what was recorded; nil if nothing could be read.
    func finish() -> (samples: [Double], sampleRate: Double)? {
        recorder?.stop()
        recorder = nil
        defer { try? FileManager.default.removeItem(at: url) }
        guard let file = try? AVAudioFile(forReading: url), file.length > 0,
              let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)),
              (try? file.read(into: buffer)) != nil, let data = buffer.floatChannelData else { return nil }
        return ((0..<Int(buffer.frameLength)).map { Double(data[0][$0]) }, file.processingFormat.sampleRate)
    }
}
