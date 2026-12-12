import CoreMotion
import Foundation
import UIKit

/// Diagnostics on standard error, so a Mac can read them live: `xcrun devicectl device process launch --console ...`
/// (no patient data: connection state, sample counts and timing only).
func log(_ message: String) {
    FileHandle.standardError.write(Data("NS \(String(format: "%.2f", ProcessInfo.processInfo.systemUptime)) \(message)\n".utf8))
}

/// Reads AirPods head motion (CMHeadphoneMotionManager, ~25 Hz) and records orientation relative to the start pose.
/// All updates arrive on the main queue.
final class MotionRecorder: NSObject, ObservableObject, CMHeadphoneMotionManagerDelegate {
    enum State: Equatable { case idle, waitingForAirPods, recording, done, error(String) }

    @Published var state: State = .idle
    @Published var connected = false
    @Published var live = HeadSample(t: 0, pitch: 0, yaw: 0, roll: 0)
    @Published var samples: [HeadSample] = []
    @Published var elapsed: Double = 0
    @Published var hint = ""
    var phaseLabel = ""  // which step of the test the samples belong to, for the CSV
    private var labels: [String] = []
    private var attempt = 0

    private let mgr = CMHeadphoneMotionManager()
    private var reference: CMAttitude?
    private var startTime: TimeInterval?
    private var duration: Double = 30

    var available: Bool { mgr.isDeviceMotionAvailable }
    var active: Bool { mgr.isDeviceMotionActive }

    var permission: String {
        switch CMHeadphoneMotionManager.authorizationStatus() {
        case .authorized: return "allowed"
        case .denied: return "denied"
        case .restricted: return "restricted"
        case .notDetermined: return "not asked yet"
        @unknown default: return "unknown"
        }
    }

    override init() {
        super.init()
        mgr.delegate = self
        log("launch: motion available=\(mgr.isDeviceMotionAvailable) permission=\(permission)")
    }

    /// Start streaming. The first sample becomes the zero pose (recalibrates yaw, pitch and roll).
    func start(seconds: Double) {
        log("start \(Int(seconds)) s: available=\(mgr.isDeviceMotionAvailable) permission=\(permission)")
        guard mgr.isDeviceMotionAvailable else {
            state = .error("Head motion not available. Use AirPods Pro, Max, or 3rd gen or later, connected to this iPhone.")
            return
        }
        if CMHeadphoneMotionManager.authorizationStatus() == .denied {
            state = .error("Motion access denied. Settings → Privacy & Security → Motion & Fitness → NeckSense.")
            return
        }
        duration = seconds
        samples = []
        labels = []
        phaseLabel = ""
        reference = nil
        startTime = nil
        elapsed = 0
        state = .waitingForAirPods
        hint = ""
        attempt += 1
        let this = attempt
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
            guard let self, self.attempt == this, self.state == .waitingForAirPods else { return }
            log("no sample 4 s after start: permission=\(self.permission) active=\(self.active)")
            self.hint = "No data from the AirPods yet (permission \(self.permission), updates \(self.active ? "on" : "off")). "
                + "Put both AirPods in, select them as the audio output on this iPhone (not the Mac), then press Stop and Start again. "
                + "If permission is denied or not asked, check Settings → Privacy & Security → Motion & Fitness → Fitness Tracking."
        }
        mgr.startDeviceMotionUpdates(to: .main) { [weak self] motion, error in
            guard let self else { return }
            if let error { log("motion error: \(error)"); self.fail(error.localizedDescription); return }
            if let motion { self.handle(motion) }
        }
    }

    /// Take the next reading as the zero pose and forget the earlier ones. The first readings after the AirPods start
    /// streaming can be tens of degrees off (seen on an iPhone 14), so call this once the patient is sitting still.
    func zero() {
        log("zero pose")
        reference = nil
        startTime = nil
        samples = []
        labels = []
        elapsed = 0
    }

    func stop() {
        log("stop after \(samples.count) samples")
        mgr.stopDeviceMotionUpdates()
        if state == .recording || state == .waitingForAirPods { state = samples.count >= 20 ? .done : .idle }
    }

    private func fail(_ msg: String) {
        mgr.stopDeviceMotionUpdates()
        state = .error(msg)
    }

    private func handle(_ m: CMDeviceMotion) {
        if reference == nil {
            reference = m.attitude.copy() as? CMAttitude
            startTime = m.timestamp
            state = .recording
        }
        guard let ref = reference, let t0 = startTime else { return }
        let a = m.attitude.copy() as! CMAttitude
        a.multiply(byInverseOf: ref)
        let deg = 180 / Double.pi
        let s = HeadSample(t: m.timestamp - t0, pitch: a.pitch * deg, yaw: a.yaw * deg, roll: a.roll * deg)
        connected = true  // data is arriving, even if no connect event fired
        live = s
        samples.append(s)
        labels.append(phaseLabel)
        if samples.count == 1 || samples.count % 25 == 0 {  // about once a second
            let background = UIApplication.shared.applicationState == .background
            let rate = s.t > 0 ? Double(samples.count - 1) / s.t : 0
            log(String(format: "sample %d t=%.1f rate=%.1f Hz pitch=%.0f yaw=%.0f roll=%.0f%@",
                       samples.count, s.t, rate, s.pitch, s.yaw, s.roll, background ? " (background)" : ""))
        }
        elapsed = s.t
        if s.t >= duration {
            mgr.stopDeviceMotionUpdates()
            state = .done
        }
    }

    /// Raw samples as CSV, for the feasibility study (paper).
    func csv() -> String {
        "t_s,pitch_deg,yaw_deg,roll_deg,step\n" + zip(samples, labels).map { s, step in
            String(format: "%.4f,%.3f,%.3f,%.3f,", s.t, s.pitch, s.yaw, s.roll) + step
        }.joined(separator: "\n")
    }

    // MARK: CMHeadphoneMotionManagerDelegate (may be called off the main queue)
    func headphoneMotionManagerDidConnect(_ manager: CMHeadphoneMotionManager) {
        log("AirPods connected")
        DispatchQueue.main.async { self.connected = true }
    }

    func headphoneMotionManagerDidDisconnect(_ manager: CMHeadphoneMotionManager) {
        log("AirPods disconnected")
        DispatchQueue.main.async {
            self.connected = false
            if self.state == .recording { self.fail("AirPods disconnected during the test.") }
        }
    }
}
