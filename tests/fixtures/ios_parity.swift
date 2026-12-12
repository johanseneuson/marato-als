// Test driver, not part of the app: runs the app's own NeckFeatures.swift and Syllables.swift on JSON from stdin.
// Built and fed by tests/test_ios_parity.py.
import Foundation

struct Neck: Decodable { let move: [HeadSample]; let hold: [HeadSample]; let plane: String }
struct Audio: Decodable { let sampleRate: Double; let samples: [Double] }
struct Cases: Decodable { let neck: [Neck]; let audio: [Audio] }

@main
struct IOSParity {
    static func main() throws {
        let cases = try JSONDecoder().decode(Cases.self, from: FileHandle.standardInput.readDataToEndOfFile())
        let neck: [Any] = cases.neck.map { c in
            guard let f = NeckMath.features(c.move, hold: c.hold, plane: TaskPlane(rawValue: c.plane)!) else { return NSNull() }
            return ["peak_vel_dps": f.neck_peak_vel_dps, "smoothness": f.neck_smoothness,
                    "offplane_ratio": f.neck_offplane_ratio, "hold_s": f.hold_s]
        }
        let audio: [Any] = cases.audio.map { a in
            let r = Syllables.features(a.samples, sampleRate: a.sampleRate)
            return ["syllables": r.syllables, "ddk_rate": r.rate.map { $0 as Any } ?? NSNull(),
                    "ddk_irregularity": r.irregularity.map { $0 as Any } ?? NSNull()]
        }
        FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: ["neck": neck, "audio": audio]))
    }
}
