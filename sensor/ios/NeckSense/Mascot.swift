import SceneKit
import SwiftUI

/// The guide: a small 3D brain with arms and legs, built here in code (our own design). It floats, blinks, waves and
/// moves its mouth while the voice is speaking. It never comments on results.
struct Mascot: UIViewRepresentable {
    var speaking = false
    @Environment(\.accessibilityReduceMotion) private var still

    func makeCoordinator() -> Animator { Animator() }

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.backgroundColor = .clear
        view.antialiasingMode = .multisampling4X
        view.scene = context.coordinator.scene
        view.delegate = context.coordinator
        view.rendersContinuously = true
        view.isPlaying = true
        view.isUserInteractionEnabled = false
        view.accessibilityElementsHidden = true
        return view
    }

    func updateUIView(_ view: SCNView, context: Context) {
        context.coordinator.speaking = speaking
        context.coordinator.still = still
    }

    final class Animator: NSObject, SCNSceneRendererDelegate {
        var speaking = false
        var still = false
        let scene = SCNScene()

        private let body = SCNNode()
        private let leftArm = SCNNode()
        private let rightArm = SCNNode()
        private var eyes: [SCNNode] = []
        private let smile = SCNNode()
        private let mouth = SCNNode()

        private static let pink = UIColor(red: 0.98, green: 0.71, blue: 0.76, alpha: 1)
        private static let deep = UIColor(red: 0.89, green: 0.49, blue: 0.58, alpha: 1)
        private static let ink = UIColor(white: 0.09, alpha: 1)

        private static func material(_ color: UIColor, shiny: Bool = false) -> SCNMaterial {
            let m = SCNMaterial()
            m.lightingModel = .blinn
            m.diffuse.contents = color
            m.specular.contents = UIColor(white: shiny ? 0.8 : 0.15, alpha: 1)
            return m
        }

        private static func ball(_ radius: CGFloat, _ color: UIColor, at p: SIMD3<Float>, scale: SIMD3<Float> = SIMD3(1, 1, 1),
                                 shiny: Bool = false) -> SCNNode {
            let sphere = SCNSphere(radius: radius)
            sphere.materials = [material(color, shiny: shiny)]
            let node = SCNNode(geometry: sphere)
            node.simdPosition = p
            node.simdScale = scale
            return node
        }

        private static func limb(_ radius: CGFloat, _ length: CGFloat, _ color: UIColor) -> SCNNode {
            let capsule = SCNCapsule(capRadius: radius, height: length)
            capsule.materials = [material(color)]
            return SCNNode(geometry: capsule)
        }

        /// A ball pushed in along winding lines, so it reads as a brain. The face area stays smooth.
        private static func brain() -> SCNGeometry {
            let rows = 120, columns = 160
            var points: [SIMD3<Float>] = []
            var colors: [SIMD3<Float>] = []
            func mix(_ a: Float, _ b: Float, _ t: Float) -> Float { a + (b - a) * t }
            for i in 0...rows {
                let lat = Float.pi * (Float(i) / Float(rows) - 0.5)
                for j in 0...columns {
                    let lon = 2 * Float.pi * Float(j) / Float(columns)
                    let n = SIMD3<Float>(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon))
                    // 0 on the face, 1 elsewhere.
                    let face = simd_length(SIMD2<Float>(n.x / 0.78, (n.y + 0.2) / 0.55))
                    let folded = n.z > 0 ? min(1, max(0, (face - 0.8) / 0.3)) : 1
                    let wave = sin(9 * n.x + 2.2 * sin(6 * n.y)) * sin(8 * n.y + 2.2 * sin(7 * n.z)) + 0.6 * sin(10 * n.z + 2 * sin(5 * n.x))
                    let fold = max(0, 1 - abs(wave) / 0.28) * folded
                    let cleft = exp(-pow(n.x / 0.055, 2)) * folded * (n.y > -0.2 ? 1 : 0)
                    let groove = max(fold, cleft)
                    let radius = 1 - 0.075 * groove + 0.03 * folded * abs(wave)
                    points.append(n * radius * SIMD3<Float>(1.08, 0.9, 0.95))
                    // Vertex colours are read as linear.
                    colors.append(SIMD3<Float>(mix(0.955, 0.66, groove), mix(0.46, 0.17, groove), mix(0.54, 0.27, groove)))
                }
            }
            var normals = [SIMD3<Float>](repeating: .zero, count: points.count)
            var indices: [UInt32] = []
            let width = columns + 1
            for i in 0..<rows {
                for j in 0..<columns {
                    let a = i * width + j, b = a + 1, c = a + width, d = c + 1
                    for t in [[a, b, c], [b, d, c]] {
                        let face = simd_cross(points[t[1]] - points[t[0]], points[t[2]] - points[t[0]])
                        t.forEach { normals[$0] += face; indices.append(UInt32($0)) }
                    }
                }
            }
            // The first and last column are the same place: share their normals so there is no seam.
            for i in 0...rows {
                let a = i * width, b = a + columns
                let sum = normals[a] + normals[b]
                normals[a] = sum
                normals[b] = sum
            }
            normals = normals.map { simd_length($0) > 0 ? simd_normalize($0) : SIMD3<Float>(0, 1, 0) }

            func source(_ v: [SIMD3<Float>], _ semantic: SCNGeometrySource.Semantic) -> SCNGeometrySource {
                let flat = v.flatMap { [$0.x, $0.y, $0.z] }
                return SCNGeometrySource(data: flat.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: semantic,
                                         vectorCount: v.count, usesFloatComponents: true, componentsPerVector: 3,
                                         bytesPerComponent: 4, dataOffset: 0, dataStride: 12)
            }
            let geometry = SCNGeometry(sources: [source(points, .vertex), source(normals, .normal), source(colors, .color)],
                                       elements: [SCNGeometryElement(indices: indices, primitiveType: .triangles)])
            geometry.materials = [material(.white)]
            geometry.firstMaterial?.isDoubleSided = true
            return geometry
        }

        override init() {
            super.init()
            scene.rootNode.addChildNode(body)
            body.addChildNode(SCNNode(geometry: Self.brain()))

            for x: Float in [-0.32, 0.32] {
                let eye = Self.ball(0.125, Self.ink, at: SIMD3(x, -0.1, 0.9), scale: SIMD3(1, 1.2, 0.6), shiny: true)
                eye.addChildNode(Self.ball(0.038, .white, at: SIMD3(0.04, 0.045, 0.11)))
                body.addChildNode(eye)
                eyes.append(eye)
                body.addChildNode(Self.ball(0.11, Self.deep, at: SIMD3(x * 1.75, -0.3, 0.8), scale: SIMD3(1, 0.65, 0.35)))
            }
            for i in 0...10 {  // a smile made of small beads
                let a = Float(i) / 10 * 2 - 1
                smile.addChildNode(Self.ball(0.028, Self.ink, at: SIMD3(a * 0.14, -0.36 + 0.075 * a * a, 0.945)))
            }
            body.addChildNode(smile)
            let open = Self.ball(0.1, Self.ink, at: .zero, scale: SIMD3(1, 1, 0.4))
            mouth.addChildNode(open)
            mouth.simdPosition = SIMD3(0, -0.34, 0.92)
            body.addChildNode(mouth)

            for (arm, side) in [(leftArm, Float(-1)), (rightArm, Float(1))] {
                arm.simdPosition = SIMD3(side * 0.98, -0.2, 0.15)
                let upper = Self.limb(0.085, 0.62, Self.deep)
                upper.simdPosition = SIMD3(0, -0.27, 0)
                arm.addChildNode(upper)
                arm.addChildNode(Self.ball(0.15, Self.pink, at: SIMD3(0, -0.6, 0)))
                body.addChildNode(arm)

                let leg = Self.limb(0.095, 0.55, Self.deep)
                leg.simdPosition = SIMD3(side * 0.36, -1.02, 0.05)
                body.addChildNode(leg)
                body.addChildNode(Self.ball(0.19, Self.deep, at: SIMD3(side * 0.39, -1.3, 0.14), scale: SIMD3(1, 0.62, 1.35)))
            }

            let camera = SCNNode()
            camera.camera = SCNCamera()
            camera.camera?.fieldOfView = 32
            camera.position = SCNVector3(0, 0.15, 5.6)
            camera.look(at: SCNVector3(0, -0.2, 0))
            scene.rootNode.addChildNode(camera)
            for (type, intensity, from) in [(SCNLight.LightType.ambient, CGFloat(520), SCNVector3Zero),
                                            (.directional, 620, SCNVector3(2, 3, 4))] {
                let node = SCNNode()
                node.light = SCNLight()
                node.light?.type = type
                node.light?.intensity = intensity
                node.position = from
                if type == .directional { node.look(at: SCNVector3Zero) }
                scene.rootNode.addChildNode(node)
            }
        }

        func renderer(_ renderer: SCNSceneRenderer, updateAtTime now: TimeInterval) {
            let t = still ? 1.0 : now
            body.simdPosition.y = Float(sin(t * 2)) * 0.045
            body.simdOrientation = simd_quatf(angle: Float(sin(t * 0.9)) * 0.16, axis: SIMD3(0, 1, 0))
            let blink: Float = t.truncatingRemainder(dividingBy: 4) < 0.14 ? 0.12 : 1.2
            eyes.forEach { $0.simdScale.y = blink }

            smile.isHidden = speaking
            mouth.isHidden = !speaking
            mouth.simdScale.y = Float(0.3 + 0.8 * abs(sin(t * 11)))

            // Arms rest slightly out; the right one waves for two of every six seconds, both gesture while speaking.
            let gesture = speaking ? Float(sin(t * 4)) * 0.22 : 0
            let waving = !speaking && !still && t.truncatingRemainder(dividingBy: 6) < 2.2
            let right = waving ? 2.35 + Float(sin(t * 9)) * 0.32 : 0.55 + gesture
            rightArm.simdOrientation = simd_quatf(angle: right, axis: SIMD3(0, 0, 1))
            leftArm.simdOrientation = simd_quatf(angle: -0.55 + gesture, axis: SIMD3(0, 0, 1))
        }
    }
}
