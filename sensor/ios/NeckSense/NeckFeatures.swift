import Foundation

/// One head-orientation sample, angles in degrees, relative to the pose at the start of the test.
struct HeadSample: Codable {
    let t: Double      // seconds since start
    let pitch: Double  // flexion (+ down) / extension
    let yaw: Double    // rotation left/right
    let roll: Double   // lateral tilt
}

/// Features sent to POST /api/sensor. Field names follow memory/CONTRACT.md `sensor`.
struct NeckFeatures: Codable {
    let neck_peak_vel_dps: Double     // 95th percentile |angular velocity| in the task plane, deg/s
    let neck_smoothness: Double       // log dimensionless jerk of the task-plane velocity (closer to 0 = smoother)
    let neck_offplane_ratio: Double   // RMS off-plane velocity / RMS task-plane velocity (0 = perfectly in plane)
    let hold_s: Double                // test duration, s
}

/// Which plane the patient moves in. Default test: nodding (flexion/extension), the movement neck weakness hits first.
enum TaskPlane: String, CaseIterable, Identifiable {
    case pitch, yaw
    var id: String { rawValue }
    var label: String { self == .pitch ? "Nod (up/down)" : "Turn (left/right)" }
}

enum NeckMath {
    /// Unwrap an angle series in degrees (removes ±360 jumps).
    static func unwrap(_ a: [Double]) -> [Double] {
        guard var prev = a.first else { return [] }
        var off = 0.0, out = [prev]
        for x in a.dropFirst() {
            var d = x + off - prev
            while d > 180 { off -= 360; d -= 360 }
            while d < -180 { off += 360; d += 360 }
            prev = x + off
            out.append(prev)
        }
        return out
    }

    /// Central-difference derivative on a possibly irregular time grid.
    static func derivative(_ x: [Double], _ t: [Double]) -> [Double] {
        let n = x.count
        guard n >= 3 else { return Array(repeating: 0, count: n) }
        var d = [Double](repeating: 0, count: n)
        for i in 0..<n {
            let a = max(i - 1, 0), b = min(i + 1, n - 1)
            let dt = t[b] - t[a]
            d[i] = dt > 0 ? (x[b] - x[a]) / dt : 0
        }
        return d
    }

    /// 3-point moving average: AirPods data at ~25 Hz is noisy enough that jerk explodes without it.
    static func smooth(_ x: [Double]) -> [Double] {
        guard x.count >= 3 else { return x }
        return x.indices.map { i in
            let a = max(i - 1, 0), b = min(i + 1, x.count - 1)
            return x[a...b].reduce(0, +) / Double(b - a + 1)
        }
    }

    static func percentile(_ x: [Double], _ p: Double) -> Double {
        guard !x.isEmpty else { return 0 }
        let s = x.sorted()
        let r = p / 100 * Double(s.count - 1)
        let lo = Int(r.rounded(.down)), hi = Int(r.rounded(.up))
        return s[lo] + (s[hi] - s[lo]) * (r - Double(lo))
    }

    static func rms(_ x: [Double]) -> Double {
        x.isEmpty ? 0 : (x.reduce(0) { $0 + $1 * $1 } / Double(x.count)).squareRoot()
    }

    /// Trapezoid integral of y over t.
    static func integral(_ y: [Double], _ t: [Double]) -> Double {
        guard y.count > 1 else { return 0 }
        return (1..<y.count).reduce(0) { $0 + 0.5 * (y[$1] + y[$1 - 1]) * (t[$1] - t[$1 - 1]) }
    }

    /// Features from a recording. Returns nil if too short (< 2 s or < 20 samples).
    static func features(_ s: [HeadSample], plane: TaskPlane = .pitch) -> NeckFeatures? {
        guard s.count >= 20, let t0 = s.first?.t, let t1 = s.last?.t, t1 - t0 >= 2 else { return nil }
        let t = s.map { $0.t }
        let pitch = smooth(unwrap(s.map { $0.pitch }))
        let yaw = smooth(unwrap(s.map { $0.yaw }))
        let roll = smooth(unwrap(s.map { $0.roll }))
        let main = plane == .pitch ? pitch : yaw
        let others = plane == .pitch ? [yaw, roll] : [pitch, roll]

        let v = derivative(main, t)
        let vOff = zip(derivative(others[0], t), derivative(others[1], t)).map { ($0 * $0 + $1 * $1).squareRoot() }
        let absV = v.map(abs)
        let peak = percentile(absV, 95)

        // Log dimensionless jerk on velocity (Balasubramanian et al. 2015 family of metrics):
        // LDLJ = -ln( T^3 / v_peak^2 * ∫ (d²v/dt²)² dt )
        let jerk = derivative(derivative(v, t), t)
        let T = t1 - t0
        let vmax = absV.max() ?? 0
        let ldlj: Double
        if vmax > 0 {
            let dlj = pow(T, 3) / (vmax * vmax) * integral(jerk.map { $0 * $0 }, t)
            ldlj = dlj > 0 ? -log(dlj) : 0
        } else { ldlj = 0 }

        let mainRms = rms(v)
        return NeckFeatures(neck_peak_vel_dps: peak,
                            neck_smoothness: ldlj,
                            neck_offplane_ratio: mainRms > 0 ? rms(vOff) / mainRms : 0,
                            hold_s: T)
    }
}
