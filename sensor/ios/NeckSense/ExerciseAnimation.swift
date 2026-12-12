import SceneKit
import SwiftUI

/// The dashboard's 3D head doing the movement: same model, same motion, camera and dotted crown arc as
/// app/src/three/HeadReplay.tsx. With `features` it replays a measured test, without it shows how to do the movement.
struct ExerciseAnimation: UIViewRepresentable {
    enum Movement { case nod, turn, hold }
    let movement: Movement
    var features: NeckFeatures? = nil

    /// HeadReplay.tsx `motion()`: angles in radians at time t (s).
    static func motion(_ features: NeckFeatures?, _ t: Double) -> (pitch: Double, yaw: Double, roll: Double) {
        let deg = Double.pi / 180, amplitude = 18 * deg, slowMotion = 0.35
        let peak = min(200, max(30, features?.neck_peak_vel_dps ?? 100)) * deg
        let w = (peak / (35 * deg)) * slowMotion
        let jerk = min(1, max(0, (-(features?.neck_smoothness ?? -5) - 5) / 5))
        let hesitation = jerk * 1.8 * deg * sin(w * t * 3 + 0.6)
        let off = min(0.45, features?.neck_offplane_ratio ?? 0) * amplitude * 0.6
        let s1 = sin(w * t)
        let eased = s1 - 0.08 * s1 * s1 * s1
        return (amplitude * eased + hesitation, off * sin(0.5 * w * t + 0.8), 0.3 * off * sin(0.65 * w * t + 1.5))
    }

    func makeCoordinator() -> Animator { Animator() }

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.backgroundColor = .clear
        view.antialiasingMode = .multisampling4X
        view.scene = context.coordinator.scene
        view.delegate = context.coordinator
        view.rendersContinuously = true
        view.isPlaying = true
        view.isAccessibilityElement = true
        return view
    }

    func updateUIView(_ view: SCNView, context: Context) {
        context.coordinator.movement = movement
        context.coordinator.features = features
        view.accessibilityLabel = movement == .nod ? "Head nodding down and up"
            : movement == .turn ? "Head turning left and right" : "Head held upright"
    }

    final class Animator: NSObject, SCNSceneRendererDelegate {
        var movement = Movement.nod
        var features: NeckFeatures?
        let scene = SCNScene()

        private let model = GLBHead.load()
        private var dots: [SCNNode] = []
        private var last: TimeInterval?
        private var time = 0.0
        private var pose = SIMD3<Float>(0, 0, 0)  // smoothed pitch, yaw, roll

        private let count = 25
        private let back = -28 * Double.pi / 180
        private let front = 34 * Double.pi / 180
        private func angle(_ i: Int) -> Double { back + Double(i) / Double(count - 1) * (front - back) }

        /// A soft shadow under the bust, like the dashboard's.
        private static func shadow() -> SCNNode {
            let size = CGSize(width: 256, height: 256)
            let image = UIGraphicsImageRenderer(size: size).image { context in
                let colors = [UIColor(white: 0, alpha: 0.22).cgColor, UIColor(white: 0, alpha: 0).cgColor] as CFArray
                guard let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 1]) else { return }
                context.cgContext.drawRadialGradient(gradient, startCenter: CGPoint(x: 128, y: 128), startRadius: 0,
                                                     endCenter: CGPoint(x: 128, y: 128), endRadius: 128, options: [])
            }
            let plane = SCNPlane(width: 2.4, height: 1.8)
            let material = SCNMaterial()
            material.lightingModel = .constant
            material.diffuse.contents = image
            material.writesToDepthBuffer = false
            material.isDoubleSided = true
            plane.materials = [material]
            let node = SCNNode(geometry: plane)
            node.eulerAngles.x = -.pi / 2
            node.position = SCNVector3(0, -0.73, 0)
            return node
        }

        override init() {
            super.init()
            scene.rootNode.addChildNode(Self.shadow())
            if let model {
                let group = SCNNode()
                group.position = SCNVector3(0, -0.72, 0)
                group.addChildNode(model.rig)
                scene.rootNode.addChildNode(group)
            }
            for i in 0..<count {
                let sphere = SCNSphere(radius: 0.013)
                let material = SCNMaterial()
                material.lightingModel = .constant
                material.writesToDepthBuffer = false
                sphere.materials = [material]
                let dot = SCNNode(geometry: sphere)
                dot.position = SCNVector3(0, -0.16 + cos(angle(i)) * 1.08, sin(angle(i)) * 1.08)
                dots.append(dot)
                scene.rootNode.addChildNode(dot)
            }

            let camera = SCNNode()
            camera.camera = SCNCamera()
            camera.camera?.fieldOfView = 35
            camera.camera?.zNear = 0.1
            camera.position = SCNVector3(1.85, 0.35, 2.45)
            camera.look(at: SCNVector3(0, 0.08, 0))
            scene.rootNode.addChildNode(camera)

            func light(_ type: SCNLight.LightType, _ intensity: CGFloat, _ color: UIColor = .white, from: SCNVector3? = nil) {
                let node = SCNNode()
                node.light = SCNLight()
                node.light?.type = type
                node.light?.intensity = intensity
                node.light?.color = color
                if let from { node.position = from; node.look(at: SCNVector3Zero) }
                scene.rootNode.addChildNode(node)
            }
            light(.ambient, 420)
            light(.directional, 750, from: SCNVector3(3, 5, 4))
            light(.directional, 350, UIColor(red: 0.86, green: 0.91, blue: 0.97, alpha: 1), from: SCNVector3(-3, 2, -3))
        }

        /// Pitch, yaw, roll to show at time t.
        private func target(_ t: Double) -> (pitch: Double, yaw: Double, roll: Double) {
            let m = ExerciseAnimation.motion(features, t)
            switch movement {
            case .nod: return m
            case .turn: return (m.yaw * 0.3, m.pitch, m.roll)  // the same curve, turning instead of nodding
            case .hold: return (0, 0, 0)
            }
        }

        func renderer(_ renderer: SCNSceneRenderer, updateAtTime now: TimeInterval) {
            let dt = min(now - (last ?? now), 0.05)
            last = now
            time += dt
            let m = target(time)
            let k = Float(1 - pow(1 - 0.14, dt * 60))  // the web's smoothing, at any frame rate
            pose += (SIMD3(Float(m.pitch), Float(m.yaw), Float(m.roll)) - pose) * k
            if let model {
                model.head.simdOrientation = simd_quatf(angle: model.restPitch + pose.x, axis: SIMD3(1, 0, 0))
                    * simd_quatf(angle: pose.y, axis: SIMD3(0, 1, 0)) * simd_quatf(angle: pose.z, axis: SIMD3(0, 0, 1))
            }

            // The blue pulse on the arc follows the pitch, with a short wake.
            let amplitude = 18 * Double.pi / 180
            func toArc(_ p: Double) -> Double { back * 0.85 + (p + amplitude) / (2 * amplitude) * (front * 0.88 - back * 0.85) }
            let active = toArc(Double(pose.x)), tail = toArc(target(max(0, time - 0.32)).pitch)
            for (i, dot) in dots.enumerated() {
                dot.isHidden = movement == .turn  // the arc shows nodding only
                let a = angle(i), distance = abs(a - active)
                let inWake = a >= min(active, tail) - 0.05 && a <= max(active, tail) + 0.05
                let glow = max(exp(-distance * distance / 0.018), inWake ? 0.55 * exp(-distance / 0.35) : 0)
                let v = CGFloat(min(1, glow))
                dot.simdScale = SIMD3(repeating: Float(0.65 + 0.85 * v))
                // #cbd5e1 (idle) to #1d4ed8 (active)
                dot.geometry?.firstMaterial?.diffuse.contents = UIColor(
                    red: (203 + (29 - 203) * v) / 255, green: (213 + (78 - 213) * v) / 255,
                    blue: (225 + (216 - 225) * v) / 255, alpha: 0.6 + 0.4 * v)
            }
        }
    }
}
