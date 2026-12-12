import AVFoundation
import CoreMotion
import SwiftUI
import UIKit

/// Team measurement screen (ticket #56, memory/PASSIVE_MONITORING.md Q1): does AirPods motion keep arriving with the
/// screen locked, at what rate, when are the AirPods reported as gone, and what does it cost in battery. It writes a
/// text log to Documents/spike.log: timing, app state and battery only, no head angles.
final class Spike: NSObject, ObservableObject, CMHeadphoneMotionManagerDelegate {
    @Published var running = false
    @Published var lines: [String] = []
    @Published var total = 0
    @Published var audioOn = false { didSet { if running { setAudio() } } }

    static let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("spike.log")

    private let mgr = CMHeadphoneMotionManager()
    private var player: AVAudioPlayer?
    private var last: TimeInterval?
    private var windowStart: TimeInterval = 0
    private var gaps: [Double] = []
    private var lags: [Double] = []
    private var observers: [NSObjectProtocol] = []

    private let clock: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "HH:mm:ss"
        return f
    }()

    override init() {
        super.init()
        mgr.delegate = self
    }

    func start() {
        running = true
        total = 0
        last = nil
        gaps = []
        lags = []
        UIDevice.current.isBatteryMonitoringEnabled = true
        note("start iOS=\(UIDevice.current.systemVersion) \(battery) motionAvailable=\(mgr.isDeviceMotionAvailable)")
        setAudio()
        let names: [(Notification.Name, String)] = [
            (UIApplication.didEnterBackgroundNotification, "app went to background"),
            (UIApplication.willEnterForegroundNotification, "app came to foreground"),
            (UIApplication.protectedDataWillBecomeUnavailableNotification, "phone locked"),
            (UIApplication.protectedDataDidBecomeAvailableNotification, "phone unlocked"),
        ]
        observers = names.map { name, text in
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.note("\(text) \(self?.battery ?? "")")
            }
        }
        mgr.startDeviceMotionUpdates(to: .main) { [weak self] motion, error in
            if let error { self?.note("motion error: \(error.localizedDescription)") }
            if let motion { self?.handle(motion.timestamp) }
        }
    }

    func stop() {
        flush()
        note("stop samples=\(total) \(battery)")
        running = false
        mgr.stopDeviceMotionUpdates()
        player?.stop()
        player = nil
        observers.forEach(NotificationCenter.default.removeObserver)
        observers = []
    }

    func clear() {
        try? FileManager.default.removeItem(at: Self.file)
        lines = []
    }

    private var battery: String {
        let state = UIDevice.current.batteryState
        let power = state == .charging || state == .full ? "charging" : "on-battery"
        return "battery=\(Int((UIDevice.current.batteryLevel * 100).rounded()))% \(power)"
    }

    private func handle(_ time: TimeInterval) {
        total += 1
        if let last {
            let dt = time - last
            if dt > 5 {
                note(String(format: "gap of %.0f s with no samples", dt))
                windowStart = time
            } else {
                gaps.append(dt)
            }
        } else {
            windowStart = time
            note("first sample")
        }
        last = time
        lags.append(ProcessInfo.processInfo.systemUptime - time)  // large values would mean late, batched delivery
        if time - windowStart >= 10 {
            flush()
            windowStart = time
        }
    }

    /// One line per 10 s of data.
    private func flush() {
        guard !gaps.isEmpty else { return }
        let sorted = gaps.sorted()
        let state = UIApplication.shared.applicationState == .background ? "background" : "foreground"
        note(String(format: "window n=%d median_dt=%.4f max_dt=%.2f median_lag=%.2f app=%@ audio=%@ ",
                    gaps.count, sorted[sorted.count / 2], sorted.last!, lags.sorted()[lags.count / 2], state,
                    audioOn ? "on" : "off") + battery)
        gaps = []
        lags = []
    }

    private func note(_ text: String) {
        let line = "\(clock.string(from: Date())) \(text)"
        log("spike \(line)")
        lines = Array((lines + [line]).suffix(12))
        let data = Data((line + "\n").utf8)
        if let handle = try? FileHandle(forWritingTo: Self.file) {
            _ = try? handle.seekToEnd()
            try? handle.write(contentsOf: data)
            try? handle.close()
        } else {
            // Readable while the phone is locked, so lines written then are not lost.
            try? data.write(to: Self.file, options: .completeFileProtectionUntilFirstUserAuthentication)
        }
    }

    /// A very quiet looping tone: with the "audio" background mode it keeps the app running when the screen is locked.
    private func setAudio() {
        note("audio \(audioOn ? "on" : "off")")
        guard audioOn else {
            player?.stop()
            player = nil
            return
        }
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try AVAudioSession.sharedInstance().setActive(true)
            player = try AVAudioPlayer(data: Self.quietTone())
            player?.numberOfLoops = -1
            player?.play()
        } catch {
            note("audio error: \(error.localizedDescription)")
        }
    }

    /// One second of a barely audible 200 Hz tone as a WAV file in memory.
    private static func quietTone() -> Data {
        let rate = 8000
        var data = Data()
        func u32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { data.append(contentsOf: $0) } }
        func u16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { data.append(contentsOf: $0) } }
        data.append(contentsOf: Array("RIFF".utf8)); u32(36 + rate * 2)
        data.append(contentsOf: Array("WAVEfmt ".utf8)); u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
        data.append(contentsOf: Array("data".utf8)); u32(rate * 2)
        for i in 0..<rate {
            let sample = Int16(30 * sin(2 * Double.pi * 200 * Double(i) / Double(rate)))
            withUnsafeBytes(of: sample.littleEndian) { data.append(contentsOf: $0) }
        }
        return data
    }

    func headphoneMotionManagerDidConnect(_ manager: CMHeadphoneMotionManager) {
        DispatchQueue.main.async { if self.running { self.note("AirPods connected") } }
    }

    func headphoneMotionManagerDidDisconnect(_ manager: CMHeadphoneMotionManager) {
        DispatchQueue.main.async { if self.running { self.note("AirPods disconnected") } }
    }
}

struct SpikeView: View {
    @StateObject private var spike = Spike()

    var body: some View {
        Form {
            Section {
                Toggle("Play quiet audio", isOn: $spike.audioOn)
                if spike.running {
                    Button("Stop", role: .destructive) { spike.stop() }
                } else {
                    Button("Start streaming") { spike.start() }
                }
                LabeledContent("Samples", value: "\(spike.total)")
            }
            Section("Log") {
                ForEach(Array(spike.lines.enumerated()), id: \.offset) { Text($0.element).font(.caption.monospaced()) }
                ShareLink("Share the whole log", item: Spike.file)
                Button("Delete the log", role: .destructive) { spike.clear() }.disabled(spike.running)
            }
        }
        .navigationTitle("Measurements")
        .navigationBarTitleDisplayMode(.inline)
    }
}
