import Foundation

/// Body of POST /api/sensor (memory/CONTRACT.md). One reading replaces the previous one on the server, so everything
/// measured goes together. What was not measured is nil and left out of the JSON.
struct SensorReading: Encodable {
    var neck_peak_vel_dps, neck_smoothness, neck_offplane_ratio, hold_s: Double?
    var turn_peak_vel_dps, turn_smoothness, turn_offplane_ratio: Double?
    var ddk_rate, ddk_irregularity: Double?
    var code: String?  // the patient's code from the doctor: says which patient page gets the test

    init(nod: NeckFeatures?, turn: NeckFeatures?, ddkRate: Double?, ddkIrregularity: Double?) {
        // The API rejects the whole reading if one value is outside its range (api/main.py SensorIn), so drop that one.
        func ok(_ v: Double?, _ range: ClosedRange<Double>) -> Double? { v.flatMap { range.contains($0) ? $0 : nil } }
        neck_peak_vel_dps = ok(nod?.neck_peak_vel_dps, 0...2000)
        neck_smoothness = ok(nod?.neck_smoothness, -100...100)
        neck_offplane_ratio = ok(nod?.neck_offplane_ratio, 0...10)
        hold_s = ok(nod?.hold_s, 0...600)
        turn_peak_vel_dps = ok(turn?.neck_peak_vel_dps, 0...2000)
        turn_smoothness = ok(turn?.neck_smoothness, -100...100)
        turn_offplane_ratio = ok(turn?.neck_offplane_ratio, 0...10)
        ddk_rate = ok(ddkRate, 0...20)
        ddk_irregularity = ok(ddkIrregularity, 0...5)
    }
}

/// The server knows no patient with that code.
struct UnknownCode: LocalizedError {
    var errorDescription: String? { "El codi no és correcte" }
}

enum SensorClient {
    /// POST /api/sensor → { ok: true }.
    static func send(_ reading: SensorReading, baseURL: String) async throws {
        try await post("/api/sensor", body: reading, baseURL: baseURL)
    }

    /// POST /api/link: does the server know this patient code?
    static func link(code: String, baseURL: String) async throws {
        try await post("/api/link", body: ["code": code], baseURL: baseURL)
    }

    private static func post(_ path: String, body: some Encodable, baseURL: String) async throws {
        var base = baseURL.trimmingCharacters(in: .whitespacesAndNewlines)
        if !base.hasPrefix("http") { base = "http://" + base }
        while base.hasSuffix("/") { base.removeLast() }
        guard let url = URL(string: base + path) else { throw URLError(.badURL) }
        var req = URLRequest(url: url, timeoutInterval: 5)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONEncoder().encode(body)
        let (_, resp) = try await URLSession.shared.data(for: req)
        guard let http = resp as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        if http.statusCode == 404 { throw UnknownCode() }
        guard (200..<300).contains(http.statusCode) else { throw URLError(.badServerResponse) }
    }
}
