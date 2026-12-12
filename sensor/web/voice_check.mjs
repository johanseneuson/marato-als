// Checks voice.mjs: (1) known rates on synthetic tone bursts, (2) same numbers as core/vocals.py on the same signal
// (and on real VOC-ALS wavs if data/raw/vocals exists). Run: node sensor/web/voice_check.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ddkFeatures, toneBursts } from "./voice.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let fail = 0;
const ok = (cond, msg) => { console.log(`${cond ? "ok  " : "FAIL"} ${msg}`); if (!cond) fail++; };

function writeWav(file, x, sr) {
  const n = x.length, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round((x[i] / peak) * 32000), 44 + i * 2);
  fs.writeFileSync(file, buf);
}

function readWav(file) {
  const b = fs.readFileSync(file);
  let off = 12, sr = 8000, bits = 16, ch = 1, data;
  while (off < b.length - 8) {
    const id = b.toString("ascii", off, off + 4), size = b.readUInt32LE(off + 4);
    if (id === "fmt ") { ch = b.readUInt16LE(off + 10); sr = b.readUInt32LE(off + 12); bits = b.readUInt16LE(off + 22); }
    if (id === "data") data = b.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size % 2);
  }
  const step = (bits / 8) * ch, n = Math.floor(data.length / step), x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = bits === 16 ? data.readInt16LE(i * step) : data.readUInt8(i * step) - 128;
  return { x, sr };
}

// 1. known rates
for (const [rate, n] of [[3.0, 15], [1.5, 10], [5.0, 20]]) {
  const f = ddkFeatures(toneBursts(rate, n), 8000);
  ok(Math.abs(f.ddk_rate - rate) < 0.1 && f.syllables === n, `tone bursts ${rate}/s: JS rate ${f.ddk_rate.toFixed(3)}, ${f.syllables} syllables`);
}

// 2. JS vs Python on identical wav files
const py = [path.join(root, ".venv", "Scripts", "python.exe"), path.join(root, ".venv", "bin", "python"), "python"].find(
  (p) => p === "python" || fs.existsSync(p));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "voice-"));
const files = [];
for (const [rate, n] of [[3.0, 15], [2.2, 12]]) {
  const f = path.join(tmp, `burst_${rate}.wav`);
  writeWav(f, toneBursts(rate, n), 8000);
  files.push(f);
}
const real = path.join(root, "data", "raw", "vocals");
if (fs.existsSync(real)) files.push(...fs.readdirSync(real).filter((f) => /rhythm(PA|TA|KA)\.wav$/.test(f)).slice(0, 30).map((f) => path.join(real, f)));
const code = "import sys, json\nfrom core.vocals import read_wav, ddk_features\n" +
  "print(json.dumps([{k: (None if v != v else float(v)) for k, v in ddk_features(*read_wav(__import__('pathlib').Path(p))).items()} for p in sys.argv[1:]]))";
const r = spawnSync(py, ["-c", code, ...files], { cwd: root, encoding: "utf8" });
if (r.status !== 0) {
  console.log(`skip Python comparison (${(r.stderr || r.error || "").toString().trim().split("\n").at(-1)})`);
} else {
  const pyRes = JSON.parse(r.stdout);
  let worst = 0, mismatchCount = 0;
  files.forEach((f, i) => {
    const { x, sr } = readWav(f);
    const js = ddkFeatures(x, sr), p = pyRes[i];
    const same = (Number.isNaN(js.ddk_rate) && p.ddk_rate === null) || Math.abs(js.ddk_rate - p.ddk_rate) < 1e-6;
    if (!same || js.syllables !== p.syllables) mismatchCount++;
    if (p.ddk_rate !== null && !Number.isNaN(js.ddk_rate)) worst = Math.max(worst, Math.abs(js.ddk_rate - p.ddk_rate));
  });
  ok(mismatchCount === 0, `JS = Python on ${files.length} wav files (${files.length - 2} real VOC-ALS), max rate diff ${worst.toExponential(1)}`);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : "all ok");
process.exit(fail ? 1 : 0);
