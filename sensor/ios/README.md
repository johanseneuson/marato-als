# NeckSense for iPhone + AirPods

Measures neck movement with the AirPods' head-motion sensors (`CMHeadphoneMotionManager`, about 25 Hz) and sends
4 features to the ALS Compass API (`POST /api/sensor`, see `memory/CONTRACT.md`). It's a research prototype, not a medical device.

**Needs:** a Mac with Xcode 15 or newer, an iPhone on iOS 16 or newer, and AirPods with head tracking. Apple supports head motion on AirPods Pro, AirPods Max and
AirPods (3rd gen) and later `[unconfirmed]`.
The app tells you on screen ("Head motion: available").

## Run it (about 10 min, first time)
1. Install XcodeGen once: `brew install xcodegen`
2. Generate the project and open it:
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
2. Sit upright, look straight ahead and press **Start**. That pose becomes zero, so yaw is recalibrated on every test.
3. Step 1 (15 s): nod down and up (or turn left and right if you picked that) as far and as fast as is comfortable.
   Step 2 (20 s): hold your head upright and read aloud. The screen says which step you're in.
4. Check the features, then press **Send to ALS Compass**. Use **Export raw samples (CSV)** for the paper's feasibility data.

## Features (must match the webcam test, sensor/web)
Orientation relative to the start pose, in degrees, unwrapped and smoothed with a 3-sample moving average, then velocity by central differences.
| field | definition |
|---|---|
| `neck_peak_vel_dps` | 95th percentile of the absolute angular velocity in the task plane (pitch for nodding, yaw for turning), in °/s |
| `neck_smoothness` | log dimensionless jerk of the task-plane velocity: `-ln(T³/v_peak² · ∫ (d²v/dt²)² dt)`. Closer to 0 means smoother. This is the LDLJ metric from Balasubramanian et al. 2015 `[unconfirmed citation, verify]` |
| `neck_offplane_ratio` | RMS of the off-plane angular speed divided by the RMS of the task-plane velocity |
| `hold_s` | longest continuous time pitch and roll stay within 10° of upright during the hold step, in seconds |

The app's source files:
- `NeckFeatures.swift`: the maths, pure Swift with no frameworks
- `MotionRecorder.swift`: the AirPods stream
- `SensorClient.swift`: sends the POST
- `ContentView.swift`: the UI

**Build status:** compiles for iOS with Xcode 27.2. Not yet run on a phone with AirPods.
