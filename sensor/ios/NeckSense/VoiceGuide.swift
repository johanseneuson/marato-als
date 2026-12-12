import AVFoundation

/// Everything the patient hears and reads during the test. Placeholders, not a validated speech test:
/// a clinician or mentor can change them here.
struct Phrases {
    let language: String
    let ready, nod, turn, hold, voiceIntro, repeatAfterMe, asFast, done: String
    let greeting, results: String  // shown by the companion, not spoken

    /// "Repeat after me: pa, pa, pa. As fast and steadily as you can."
    func syllable(_ s: String) -> String { "\(repeatAfterMe) \(s), \(s), \(s), \(s). \(asFast)" }

    static let catalan = Phrases(
        language: "ca-ES",
        ready: "Seu amb l'esquena recta, mira endavant i no et moguis.",
        nod: "Ara baixa i puja el cap, tan lluny i tan de pressa com puguis sense fer-te mal.",
        turn: "Ara gira el cap a l'esquerra i a la dreta, tan lluny i tan de pressa com puguis sense fer-te mal.",
        hold: "Mantén el cap recte i mira endavant, sense parlar.",
        voiceIntro: "Molt bé. Ara farem la veu. No et treguis els auriculars.",
        repeatAfterMe: "Repeteix després de mi:",
        asFast: "Tan de pressa i regular com puguis.",
        done: "Molt bé. Ja hem acabat.",
        greeting: "Hola! T'acompanyo. Posa't els AirPods i apuja el volum.",
        results: "Ja està! Aquí tens el que he mesurat.")

    /// The Catalan sentences recorded in NeckSense/Voice with an AI voice (Google Gemini TTS, "Laomedeia").
    /// Change a sentence above and its recording must be made again, or the app keeps saying the old one.
    static let recordings: [String: String] = [
        catalan.ready: "voice_ready", catalan.nod: "voice_nod", catalan.turn: "voice_turn", catalan.hold: "voice_hold",
        catalan.voiceIntro: "voice_voiceIntro", catalan.done: "voice_done", catalan.syllable("pa"): "voice_pa",
        catalan.syllable("ta"): "voice_ta", catalan.syllable("ka"): "voice_ka",
    ]

    static let spanish = Phrases(
        language: "es-ES",
        ready: "Siéntate con la espalda recta, mira al frente y no te muevas.",
        nod: "Ahora baja y sube la cabeza, tan lejos y tan rápido como puedas sin hacerte daño.",
        turn: "Ahora gira la cabeza a la izquierda y a la derecha, tan lejos y tan rápido como puedas sin hacerte daño.",
        hold: "Mantén la cabeza recta y mira al frente, sin hablar.",
        voiceIntro: "Muy bien. Ahora la voz. No te quites los auriculares.",
        repeatAfterMe: "Repite después de mí:",
        asFast: "Tan rápido y regular como puedas.",
        done: "Muy bien. Hemos terminado.",
        greeting: "¡Hola! Te acompaño. Ponte los AirPods y sube el volumen.",
        results: "¡Listo! Esto es lo que he medido.")
}

/// Speaks an instruction and returns when it has finished, so measurement windows start after the voice.
@MainActor
final class VoiceGuide: NSObject, ObservableObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    @Published var muted = false {
        didSet { if muted { silence() } }
    }
    @Published private(set) var text = ""
    @Published private(set) var speaking = false

    let phrases: Phrases
    var usesFallback: Bool { phrases.language != Phrases.catalan.language }

    private let synth = AVSpeechSynthesizer()  // only for a sentence with no recording
    private var player: AVAudioPlayer?
    private var finished: CheckedContinuation<Void, Never>?
    private var again = false

    override init() {
        // With the recordings in the app, Catalan does not depend on the voices installed on the phone.
        let recorded = Bundle.main.url(forResource: "voice_ready", withExtension: "m4a") != nil
        let hasCatalan = AVSpeechSynthesisVoice.speechVoices().contains { $0.language == Phrases.catalan.language }
        phrases = recorded || hasCatalan ? .catalan : .spanish
        super.init()
        synth.delegate = self
    }

    func say(_ sentence: String) async {
        text = sentence
        log("say (\(phrases.language), muted=\(muted)): \(sentence.prefix(40))")
        repeat {
            again = false
            if muted {
                // Time to read it instead.
                try? await Task.sleep(nanoseconds: UInt64(Double(sentence.count) * 0.06 * 1e9))
            } else {
                await speak(sentence)
            }
        } while again && !Task.isCancelled
    }

    /// "Repeat the instruction" button. While an instruction is being given this restarts it (and the wait).
    func repeatLast() {
        guard !text.isEmpty else { return }
        if finished != nil {
            again = true
            silence()
        } else if !muted && !play(text) {
            synth.speak(utterance(text))
        }
    }

    func stop() {
        again = false
        text = ""
        silence()
        resume()
    }

    /// Cut off whatever is being said. The synthesiser reports it through its delegate; the player does not.
    private func silence() {
        synth.stopSpeaking(at: .immediate)
        if let player {
            player.stop()
            resume()
        }
    }

    /// Play the recording of a sentence, if there is one.
    private func play(_ sentence: String) -> Bool {
        guard let name = Phrases.recordings[sentence], let url = Bundle.main.url(forResource: name, withExtension: "m4a"),
              let next = try? AVAudioPlayer(contentsOf: url) else { return false }
        activateSession()
        next.delegate = self
        player = next
        return next.play()
    }

    private func activateSession() {
        let session = AVAudioSession.sharedInstance()
        // During the voice test the session is already recording: leave it, or the microphone would change.
        if session.category != .playAndRecord {
            try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        }
        try? session.setActive(true)
    }

    private func utterance(_ sentence: String) -> AVSpeechUtterance {
        activateSession()
        let u = AVSpeechUtterance(string: sentence)
        u.voice = AVSpeechSynthesisVoice(language: phrases.language)
        u.rate = AVSpeechUtteranceDefaultSpeechRate * 0.9
        return u
    }

    private func speak(_ sentence: String) async {
        resume()
        synth.stopSpeaking(at: .immediate)
        player?.stop()
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
            finished = c
            speaking = true
            if !play(sentence) { synth.speak(utterance(sentence)) }
        }
    }

    private func resume() {
        player = nil
        speaking = false
        finished?.resume()
        finished = nil
    }

    nonisolated func audioPlayerDidFinishPlaying(_ ended: AVAudioPlayer, successfully flag: Bool) {
        let finishedPlayer = ObjectIdentifier(ended)
        Task { @MainActor in
            if let player = self.player, ObjectIdentifier(player) == finishedPlayer { self.resume() }
        }
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { ended(u) }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { ended(u) }

    nonisolated private func ended(_ u: AVSpeechUtterance) {
        let spoken = u.speechString
        Task { @MainActor in
            // A late "cancelled" for an earlier sentence must not end the wait for the current one.
            if spoken == self.text || self.text.isEmpty { self.resume() }
        }
    }
}
