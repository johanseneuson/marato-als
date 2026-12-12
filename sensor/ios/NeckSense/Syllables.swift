import Foundation

/// Syllable-repetition (pa-ta-ka) features: a port of core/vocals.py and sensor/web/voice.mjs, so the app gives the
/// same numbers as the analysis on real VOC-ALS recordings (paper/results/T98.md). Pure Swift, no frameworks.
enum Syllables {
    struct Result {
        let syllables: Int
        let rate: Double?          // syllables per second, nil with fewer than 4 syllables
        let irregularity: Double?  // SD / mean of the gaps between syllables
    }

    static func percentile(_ values: [Double], _ p: Double) -> Double {
        let s = values.sorted()
        guard !s.isEmpty else { return .nan }
        let k = Double(s.count - 1) * p / 100, lo = Int(k.rounded(.down)), hi = Int(k.rounded(.up))
        return s[lo] + (s[hi] - s[lo]) * (k - Double(lo))
    }

    /// scipy.signal.find_peaks(x, height, distance, prominence) for the subset used here, in scipy's order.
    static func findPeaks(_ x: [Double], height: Double, distance: Int, prominence: Double) -> [Int] {
        var peaks: [Int] = []
        var i = 1
        while i < x.count - 1 {
            if x[i - 1] < x[i] {
                var j = i
                while j + 1 < x.count - 1 && x[j + 1] == x[i] { j += 1 }
                if x[j + 1] < x[i] { peaks.append((i + j) / 2); i = j }
            }
            i += 1
        }
        peaks = peaks.filter { x[$0] >= height }
        if distance > 1 && !peaks.isEmpty {
            var keep = [Bool](repeating: true, count: peaks.count)
            let order = peaks.indices.sorted { (x[peaks[$0]], $0) > (x[peaks[$1]], $1) }
            for k in order where keep[k] {
                var j = k - 1
                while j >= 0 && peaks[k] - peaks[j] < distance { keep[j] = false; j -= 1 }
                j = k + 1
                while j < peaks.count && peaks[j] - peaks[k] < distance { keep[j] = false; j += 1 }
            }
            peaks = peaks.indices.filter { keep[$0] }.map { peaks[$0] }
        }
        return peaks.filter { p in
            var leftMin = x[p], rightMin = x[p]
            var i = p - 1
            while i >= 0 && x[i] <= x[p] { leftMin = min(leftMin, x[i]); i -= 1 }
            i = p + 1
            while i < x.count && x[i] <= x[p] { rightMin = min(rightMin, x[i]); i += 1 }
            return x[p] - max(leftMin, rightMin) >= prominence
        }
    }

    /// Times (s) of syllable energy peaks: 10 ms RMS envelope in dB, peaks at least 70 ms apart.
    static func onsets(_ x: [Double], sampleRate: Double) -> [Double] {
        let peak = x.reduce(0) { max($0, abs($1)) }
        let scale = peak > 0 ? peak : 1
        let hop = Int(sampleRate * 0.01), frames = hop > 0 ? x.count / hop : 0
        guard frames >= 10 else { return [] }
        let env = (0..<frames).map { f -> Double in
            var sum = 0.0
            for i in (f * hop)..<((f + 1) * hop) { sum += (x[i] / scale) * (x[i] / scale) }
            return (sum / Double(hop)).squareRoot()
        }
        let db = (0..<frames).map { f -> Double in
            let smooth = ((f > 0 ? env[f - 1] : 0) + env[f] + (f < frames - 1 ? env[f + 1] : 0)) / 3
            return 20 * log10(smooth + 1e-6)
        }
        let floorDb = percentile(db, 10), top = db.max()!
        return findPeaks(db, height: floorDb + 0.35 * (top - floorDb), distance: 7,
                         prominence: max(3, 0.2 * (top - floorDb))).map { Double($0) * 0.01 }
    }

    static func features(_ x: [Double], sampleRate: Double) -> Result {
        let t = onsets(x, sampleRate: sampleRate)
        guard t.count >= 4 else { return Result(syllables: t.count, rate: nil, irregularity: nil) }
        let gaps = zip(t.dropFirst(), t).map { $0 - $1 }
        let mean = gaps.reduce(0, +) / Double(gaps.count)
        let sd = (gaps.reduce(0) { $0 + ($1 - mean) * ($1 - mean) } / Double(gaps.count)).squareRoot()
        return Result(syllables: t.count, rate: Double(t.count - 1) / (t.last! - t.first!), irregularity: sd / mean)
    }

    /// Median and interquartile range of syllable rate in real VOC-ALS recordings (fixtures/voice_reference.json,
    /// paper/results/T104.md). Italian, one phone model, apparently paced: indicative only.
    static let reference: [(group: String, median: Double, q25: Double, q75: Double)] = [
        ("Persones sanes", 2.76, 2.19, 3.27),
        ("ELA, deglució normal", 2.66, 2.13, 3.14),
        ("ELA, canvi inicial de deglució", 2.06, 1.63, 2.46),
        ("ELA, deglució alterada", 1.50, 1.39, 1.70),
    ]
}
