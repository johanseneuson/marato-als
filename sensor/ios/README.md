# NeckSense for iPhone + AirPods

Measures neck movement with the AirPods' head-motion sensors (`CMHeadphoneMotionManager`, 50 Hz measured on an iPhone 14) and sends
the results to the ALS Compass API (`POST /api/sensor`, see `memory/CONTRACT.md`). It's a research prototype, not a medical device.

**Needs:** a Mac with Xcode 15 or newer, an iPhone on iOS 16 or newer, and AirPods with head tracking. Apple supports head motion on AirPods Pro, AirPods Max and
AirPods (3rd gen) and later `[unconfirmed]`.
The app tells you on screen ("Head motion: available").

## Run it (about 10 min, first time)
1. Install XcodeGen once: `brew install xcodegen`
2. Put your Apple team id in `Local.xcconfig` (not in git) as `DEVELOPMENT_TEAM = XXXXXXXXXX`, so regenerating the project
   keeps it. Then generate the project and open it:
   ```
   cd sensor/ios
   xcodegen
   open NeckSense.xcodeproj
   ```
3. In Xcode: click the **NeckSense** target → **Signing & Capabilities** → Team = your Apple ID (Personal Team is fine).
   If the bundle id clashes, change `org.marato-als.NeckSense` to something unique.
4. Plug in the iPhone, select it as the run destination, press **Run** (⌘R). The first time, on the iPhone go to
   Settings → General → VPN & Device Management → trust your developer certificate.
5. Put the AirPods in your ears, connected to that iPhone. Allow Motion access when asked.

No XcodeGen? Make a new Xcode project (iOS App, SwiftUI, name NeckSense), delete its generated `ContentView.swift` and
`NeckSenseApp.swift`, drag in the files from `NeckSense/`, and add to Info: `Privacy - Motion Usage Description` and
`App Transport Security Settings → Allow Local Networking = YES`.

## Do the test
1. On the laptop, start the API (port 8000) and find its LAN IP (`ipconfig` on Windows, `ipconfig getifaddr en0` on a Mac).
   In the app, set **API base URL** to `http://<that IP>:8000`. Phone and laptop must be on the same Wi-Fi
   (the eduroam network often blocks device-to-device traffic, so use a phone hotspot instead).
2. Sit upright and press **Comença la prova**. The app is in Catalan. Each step has its own screen: the figure, the
   spoken instruction (Spanish voice if the phone has no Catalan one; Configuració says so), a countdown and the step
   tabs. The zero pose is taken after "sit still and look ahead": the first readings from the AirPods can be tens of
   degrees off, so they are not used.
3. Nod for 15 s, turn left and right for 15 s, hold your head upright in silence for 20 s, then say /pa/, /ta/ and /ka/
   for 6 s each, as fast and steadily as you can (the browser voice test's rounds). Features are computed for both
   movements. After the welcome page the app asks for the patient's 6-digit code, again each time it is reopened; it is not stored and the test
   cannot be reached without one (from the patient page of the dashboard; also in
   Settings). **Envia a ALS Compass** sends everything measured in one `POST /api/sensor`: nod, turn and voice (syllable
   rate and irregularity, averaged over the three rounds). The AirPods microphone is used; the syllable rate is computed on the phone with the same algorithm as
   `core/vocals.py`, shown next to the VOC-ALS figures, and the audio is never written to a file.
   **Només la prova de veu** runs just this step. Do not mirror the iPhone to a Mac while testing: the app then records
   silence. The phrases are placeholders in `VoiceGuide.swift`, not a validated speech test.
4. Check the results, then press **Envia a ALS Compass**. Use **Exporta les dades (CSV)** for the paper's feasibility data.

## Features (must match the webcam test, sensor/web)
Orientation relative to the start pose, in degrees, unwrapped and smoothed with a 3-sample moving average, then velocity by central differences.
| field | definition |
|---|---|
| `neck_peak_vel_dps` | 95th percentile of the absolute angular velocity in the task plane (pitch for nodding, yaw for turning), in °/s |
| `neck_smoothness` | log dimensionless jerk of the task-plane velocity: `-ln(T³/v_peak² · ∫ (d²v/dt²)² dt)`. Closer to 0 means smoother. This is the LDLJ metric from Balasubramanian et al. 2015 `[unconfirmed citation, verify]` |
| `neck_offplane_ratio` | RMS of the off-plane angular speed divided by the RMS of the task-plane velocity |
| `hold_s` | longest continuous time pitch and roll stay within 10° of upright during the hold step, in seconds |

The app's source files:
- `ContentView.swift`: the guided test and its screens
- `ResultsView.swift`, `SettingsView.swift`, `Style.swift`: results, settings (server, movement, diagnostics), colours
- `VoiceGuide.swift`: the spoken instructions and their text
- `MicRecorder.swift`, `Syllables.swift`: the pa-ta-ka recording and its syllable rate
- `ExerciseAnimation.swift`: the figure showing each movement
- `SpikeView.swift`: team screen measuring background delivery, rate, wear events and battery (writes `spike.log`)
- `ExerciseAnimation.swift`, `GLBHead.swift`: the dashboard's 3D head (`app/public/models/head_airpods.glb`) with the same
  motion as `app/src/three/HeadReplay.tsx`
- `Voice/`: the spoken Catalan instructions, AI-generated once with Google Gemini TTS (voice "Laomedeia",
  `gemini-3.8-flash-tts`); the app plays these files and sends no audio or text anywhere to speak
- `WelcomeView.swift`: the first page. `tools/icon.swift` makes the app icon from `tools/icon.svg`
- `BrainDoctor.swift`, `Companion.swift`: the brain doctor guide, drawn and animated in code (own design), and its speech bubble
- `NeckFeatures.swift`: the maths, pure Swift with no frameworks
- `MotionRecorder.swift`: the AirPods stream
- `SensorClient.swift`: sends the POST
- `ContentView.swift`: the UI

**Build status:** built with Xcode 27.2 and run on an iPhone 14, where AirPods head motion streams. The app logs
connection state and sample rate to standard error: `xcrun devicectl device process launch --console --device <id>
org.marato-als.NeckSense`.

## Credits
Head model: 3D head scan by Lee Perry-Smith (Infinite-Realities), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/),
with AirPods and a neck rig added; based on a work at triplegangers.com.
