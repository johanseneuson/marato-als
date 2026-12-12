// Download MediaPipe (library, wasm, face model) so the webcam test runs without internet: node scripts/vendor_mediapipe.mjs
// Files go to sensor/web/vendor/ (ignored by git). The page uses them when present and the CDN otherwise.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "sensor", "web", "vendor");
const PKG = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const FILES = {
  "vision_bundle.mjs": `${PKG}/vision_bundle.mjs`,
  "wasm/vision_wasm_internal.js": `${PKG}/wasm/vision_wasm_internal.js`,
  "wasm/vision_wasm_internal.wasm": `${PKG}/wasm/vision_wasm_internal.wasm`,
  "wasm/vision_wasm_nosimd_internal.js": `${PKG}/wasm/vision_wasm_nosimd_internal.js`,
  "wasm/vision_wasm_nosimd_internal.wasm": `${PKG}/wasm/vision_wasm_nosimd_internal.wasm`,
  "face_landmarker.task": "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
};

for (const [name, url] of Object.entries(FILES)) {
  const file = path.join(out, name);
  if (fs.existsSync(file)) { console.log(`have ${name}`); continue; }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.part`, bytes); // never leave a half file behind under the real name
  fs.renameSync(`${file}.part`, file);
  console.log(`got  ${name} (${(bytes.length / 1e6).toFixed(1)} MB)`);
}
console.log(`MediaPipe is local in ${path.relative(process.cwd(), out)}`);
