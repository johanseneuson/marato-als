import SceneKit
import UIKit

/// Loads the dashboard's head model (app/public/models/head_airpods.glb) into SceneKit. It reads only what that file
/// uses: triangle meshes skinned to two bones (Torso, Head) with flat-colour materials.
/// The head is the 3D scan by Lee Perry-Smith (Infinite-Realities), CC BY 3.0.
struct GLBHead {
    let rig: SCNNode    // holds the bones and meshes
    let head: SCNNode   // the bone to rotate
    let restPitch: Float

    private struct File: Decodable {
        struct Node: Decodable { let name: String?; let children: [Int]?; let mesh: Int?; let rotation: [Float]?; let translation: [Float]?; let scale: [Float]? }
        struct Primitive: Decodable { let attributes: [String: Int]; let indices: Int; let material: Int? }
        struct Mesh: Decodable { let primitives: [Primitive] }
        struct Accessor: Decodable { let bufferView: Int; let byteOffset: Int?; let componentType: Int; let count: Int; let type: String; let normalized: Bool? }
        struct View: Decodable { let byteOffset: Int?; let byteStride: Int? }
        struct Skin: Decodable { let joints: [Int]; let inverseBindMatrices: Int }
        struct PBR: Decodable { let baseColorFactor: [CGFloat]?; let roughnessFactor: CGFloat?; let metallicFactor: CGFloat? }
        struct Material: Decodable { let pbrMetallicRoughness: PBR? }
        let nodes: [Node]
        let meshes: [Mesh]
        let accessors: [Accessor]
        let bufferViews: [View]
        let skins: [Skin]
        let materials: [Material]
    }

    static func load() -> GLBHead? {
        guard let url = Bundle.main.url(forResource: "head_airpods", withExtension: "glb"),
              let data = try? Data(contentsOf: url), data.count > 28 else { return nil }
        func u32(_ at: Int) -> Int { data.withUnsafeBytes { Int($0.loadUnaligned(fromByteOffset: at, as: UInt32.self)) } }
        let jsonLength = u32(12)
        let binStart = 20 + jsonLength + 8
        guard binStart <= data.count,
              let file = try? JSONDecoder().decode(File.self, from: data.subdata(in: 20..<(20 + jsonLength))),
              let skin = file.skins.first else { return nil }

        /// Every component of an accessor, as Float (normalised integers are scaled to 0...1).
        func values(_ index: Int) -> (numbers: [Float], width: Int) {
            let a = file.accessors[index], view = file.bufferViews[a.bufferView]
            let width = ["SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16][a.type] ?? 1
            let size = [5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4][a.componentType] ?? 4
            let stride = view.byteStride ?? size * width
            let start = binStart + (view.byteOffset ?? 0) + (a.byteOffset ?? 0)
            var out = [Float](repeating: 0, count: a.count * width)
            data.withUnsafeBytes { raw in
                for i in 0..<a.count {
                    for c in 0..<width {
                        let at = start + i * stride + c * size
                        let v: Float
                        switch a.componentType {
                        case 5126: v = raw.loadUnaligned(fromByteOffset: at, as: Float.self)
                        case 5125: v = Float(raw.loadUnaligned(fromByteOffset: at, as: UInt32.self))
                        case 5123: v = Float(raw.loadUnaligned(fromByteOffset: at, as: UInt16.self)) / (a.normalized == true ? 65535 : 1)
                        case 5121: v = Float(raw[at]) / (a.normalized == true ? 255 : 1)
                        default: v = 0
                        }
                        out[i * width + c] = v
                    }
                }
            }
            return (out, width)
        }

        func source(_ numbers: [Float], _ semantic: SCNGeometrySource.Semantic, width: Int) -> SCNGeometrySource {
            SCNGeometrySource(data: numbers.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: semantic,
                              vectorCount: numbers.count / width, usesFloatComponents: true, componentsPerVector: width,
                              bytesPerComponent: 4, dataOffset: 0, dataStride: 4 * width)
        }

        let nodes = file.nodes.map { n -> SCNNode in
            let node = SCNNode()
            node.name = n.name
            if let t = n.translation { node.simdPosition = SIMD3(t[0], t[1], t[2]) }
            if let q = n.rotation { node.simdOrientation = simd_quatf(ix: q[0], iy: q[1], iz: q[2], r: q[3]) }
            if let s = n.scale { node.simdScale = SIMD3(s[0], s[1], s[2]) }
            return node
        }
        for (i, n) in file.nodes.enumerated() { n.children?.forEach { nodes[i].addChildNode(nodes[$0]) } }
        guard let rigIndex = file.nodes.firstIndex(where: { $0.name == "NeckRig" }),
              let headIndex = file.nodes.firstIndex(where: { $0.name == "Head" }) else { return nil }
        let rig = nodes[rigIndex]

        let inverse = values(skin.inverseBindMatrices).numbers
        let bindTransforms = skin.joints.indices.map { j -> NSValue in
            let column = { (c: Int) in SIMD4<Float>(inverse[j * 16 + c * 4], inverse[j * 16 + c * 4 + 1], inverse[j * 16 + c * 4 + 2], inverse[j * 16 + c * 4 + 3]) }
            return NSValue(scnMatrix4: SCNMatrix4(simd_float4x4(column(0), column(1), column(2), column(3))))
        }

        for (i, n) in file.nodes.enumerated() {
            guard let meshIndex = n.mesh else { continue }
            for primitive in file.meshes[meshIndex].primitives {
                guard let p = primitive.attributes["POSITION"], let normal = primitive.attributes["NORMAL"],
                      let joints = primitive.attributes["JOINTS_0"], let weights = primitive.attributes["WEIGHTS_0"] else { continue }
                let indices = values(primitive.indices).numbers.map { UInt32($0) }
                let element = SCNGeometryElement(indices: indices, primitiveType: .triangles)
                let geometry = SCNGeometry(sources: [source(values(p).numbers, .vertex, width: 3),
                                                     source(values(normal).numbers, .normal, width: 3)], elements: [element])

                let pbr = primitive.material.flatMap { file.materials[$0].pbrMetallicRoughness }
                let c = pbr?.baseColorFactor ?? [1, 1, 1, 1]
                let srgb = { (v: CGFloat) in v <= 0.0031308 ? 12.92 * v : 1.055 * pow(v, 1 / 2.4) - 0.055 }  // glTF colours are linear
                let material = SCNMaterial()
                material.lightingModel = .physicallyBased
                material.diffuse.contents = UIColor(red: srgb(c[0]), green: srgb(c[1]), blue: srgb(c[2]), alpha: 1)
                material.roughness.contents = pbr?.roughnessFactor ?? 1
                material.metalness.contents = pbr?.metallicFactor ?? 0
                material.isDoubleSided = true
                geometry.materials = [material]

                let boneNumbers = values(joints).numbers.map { UInt8($0) }
                let boneIndices = SCNGeometrySource(data: Data(boneNumbers), semantic: .boneIndices, vectorCount: boneNumbers.count / 4,
                                                    usesFloatComponents: false, componentsPerVector: 4, bytesPerComponent: 1,
                                                    dataOffset: 0, dataStride: 4)
                let mesh = SCNNode(geometry: geometry)
                let skinner = SCNSkinner(baseGeometry: geometry, bones: skin.joints.map { nodes[$0] },
                                         boneInverseBindTransforms: bindTransforms,
                                         boneWeights: source(values(weights).numbers, .boneWeights, width: 4),
                                         boneIndices: boneIndices)
                skinner.skeleton = rig
                mesh.skinner = skinner
                nodes[i].addChildNode(mesh)
            }
        }
        let q = file.nodes[headIndex].rotation ?? [0, 0, 0, 1]
        return GLBHead(rig: rig, head: nodes[headIndex], restPitch: 2 * atan2(q[0], q[3]))
    }
}
