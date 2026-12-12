// NeckSense webcam test: MediaPipe Face Landmarker head pose → guided 60 s routine → CONTRACT sensor features.
import { eulerFromMatrix, contractFeatures, movementFeatures, holdSeconds } from "./features.mjs";

// Local copy (node scripts/vendor_mediapipe.mjs) if there is one, so the test works offline; the CDN otherwise.
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const local = (p) => new URL(`./vendor/${p}`, import.meta.url).href;
const vendored = await fetch(local("face_landmarker.task"), { method: "HEAD" }).then((r) => r.ok, () => false);
const LIB = vendored ? local("vision_bundle.mjs") : `${CDN}/vision_bundle.mjs`;
const WASM = vendored ? local("wasm") : `${CDN}/wasm`;
const MODEL = vendored ? local("face_landmarker.task")
  : "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// The routine. Pancani et al. 2017: extension and lateral flexion were the most affected movements, so "look up" is in.
const PHASES = [
  { key: "calib", s: 5, title: "Look straight at the screen", sub: "Sit upright and stay still. This sets your zero position." },
  { key: "nod", s: 15, title: "Nod down and up", sub: "As far and as fast as is comfortable. Keep going until the timer ends." },
  { key: "turn", s: 15, title: "Turn your head left and right", sub: "As far and as fast as is comfortable." },
  { key: "up", s: 5, title: "Look up at the ceiling, then back", sub: "Slowly, once or twice." },
  { key: "hold", s: 20, title: "Hold your head upright and read aloud", sub: "“The north wind and the sun were disputing which was the stronger, when a traveller came along wrapped in a warm cloak.”" },
];
const TOTAL = PHASES.reduce((a, p) => a + p.s, 0);

const $ = (id) => document.getElementById(id);
const video = $("video"), plot = $("plot"), ctx = plot.getContext("2d");
// Under the app (/necksense/, e.g. on a phone through the tunnel) the API is same-origin.
const embedded = location.pathname.startsWith("/necksense");
$("api").value = embedded ? location.origin : localStorage.getItem("necksense_api") || "http://localhost:8000";

let landmarker = null, running = false, t0 = 0, zero = null, calib = [];
let seg = {}, trace = [], result = null;

async function init() {
  try {
    const { FaceLandmarker, FilesetResolver } = await import(LIB);
    const fs = await FilesetResolver.forVisionTasks(WASM);
    landmarker = await FaceLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
      runningMode: "VIDEO", numFaces: 1, outputFacialTransformationMatrixes: true,
    });
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    await video.play();
    $("status").textContent = "Ready.";
    $("start").disabled = false;
    requestAnimationFrame(loop);
  } catch (e) {
    $("status").textContent = "Could not start camera or tracker: " + e.message;
  }
}

function phaseAt(t) {
  let acc = 0;
  for (const p of PHASES) { if (t < acc + p.s) return { ...p, left: acc + p.s - t }; acc += p.s; }
  return null;
}

let lastTs = -1;
function loop() {
  requestAnimationFrame(loop);
  if (!landmarker || video.readyState < 2) return;
  const now = performance.now();
  if (now === lastTs) return;
  lastTs = now;
  const r = landmarker.detectForVideo(video, now);
  const m = r.facialTransformationMatrixes && r.facialTransformationMatrixes[0];
  if (!m) { if (running) $("status").textContent = "Face not found: move into view."; return; }
  const e = eulerFromMatrix(m.data);
  const t = (now - t0) / 1000;

  if (running) {
    const ph = phaseAt(t);
    if (!ph) return finish();
    $("prompt").innerHTML = `${ph.title} · ${Math.ceil(ph.left)} s<small>${ph.sub}</small>`;
    $("bar").firstElementChild.style.width = `${(100 * t) / TOTAL}%`;
    $("status").textContent = "Recording…";
    if (ph.key === "calib") { calib.push(e); return; }
    if (!zero) zero = mean(calib.length ? calib : [e]);
    const s = { t, pitch: e.pitch - zero.pitch, yaw: e.yaw - zero.yaw, roll: e.roll - zero.roll };
    (seg[ph.key] ||= []).push(s);
    trace.push(s);
  } else {
    trace.push({ t: now / 1000, pitch: e.pitch, yaw: e.yaw, roll: e.roll });
  }
  if (trace.length > 600) trace.shift();
  draw();
}

const mean = (a) => ({
  pitch: a.reduce((s, x) => s + x.pitch, 0) / a.length,
  yaw: a.reduce((s, x) => s + x.yaw, 0) / a.length,
  roll: a.reduce((s, x) => s + x.roll, 0) / a.length,
});

function draw() {
  const W = plot.width, H = plot.height;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#30363d"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  const pts = trace.slice(-300);
  if (pts.length < 2) return;
  const tMin = pts[0].t, tMax = pts[pts.length - 1].t || tMin + 1;
  const base = running ? { pitch: 0, yaw: 0, roll: 0 } : mean(pts);
  const css = getComputedStyle(document.documentElement);
  for (const k of ["pitch", "yaw", "roll"]) {
    ctx.strokeStyle = css.getPropertyValue("--" + k).trim(); ctx.lineWidth = 2.5;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = ((p.t - tMin) / Math.max(tMax - tMin, 1e-3)) * W;
      const y = H / 2 - ((p[k] - base[k]) / 60) * (H / 2); // ±60° full scale
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  }
}

function start() {
  seg = {}; trace = []; calib = []; zero = null; result = null;
  t0 = performance.now(); running = true;
  $("start").disabled = true; $("stop").disabled = false; $("send").disabled = true; $("dl").disabled = true;
  for (const id of ["f_vel", "f_smooth", "f_off", "f_hold"]) $(id).textContent = "–";
  $("sendStatus").textContent = "";
}

function finish() {
  running = false;
  $("start").disabled = false; $("stop").disabled = true;
  $("bar").firstElementChild.style.width = "100%";
  const sensor = contractFeatures(seg);
  if (!sensor) {
    $("prompt").innerHTML = "Not enough data<small>Keep your face in view during the nod step and try again.</small>";
    $("status").textContent = "";
    return;
  }
  result = {
    sensor,
    extra: {
      turn: movementFeatures(seg.turn || [], "yaw"),
      look_up_range_deg: seg.up ? Math.max(...seg.up.map((s) => -s.pitch)) : null,
      hold_window_s: seg.hold ? holdSeconds(seg.hold, 1e9) : null,
    },
    source: "webcam-mediapipe", recorded_at: new Date().toISOString(), samples: seg,
  };
  $("f_vel").textContent = sensor.neck_peak_vel_dps.toFixed(0);
  $("f_smooth").textContent = sensor.neck_smoothness.toFixed(1);
  $("f_off").textContent = sensor.neck_offplane_ratio.toFixed(2);
  $("f_hold").textContent = sensor.hold_s.toFixed(1);
  $("prompt").innerHTML = "Done ✓<small>Check the numbers on the right, then send them to ALS Compass.</small>";
  $("status").textContent = "";
  $("send").disabled = false; $("dl").disabled = false;
}

async function send() {
  const base = $("api").value.trim().replace(/\/+$/, "");
  localStorage.setItem("necksense_api", base);
  $("sendStatus").textContent = "Sending…";
  try {
    const r = await fetch(base + "/api/sensor", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result.sensor),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    $("sendStatus").textContent = "Sent ✓";
  } catch (e) {
    $("sendStatus").textContent = `Failed (${e.message}). Is the API running at ${base}?`;
  }
}

function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 1)], { type: "application/json" }));
  a.download = `necksense_${result.recorded_at.replace(/[:.]/g, "-")}.json`;
  a.click();
}

$("start").onclick = start;
$("stop").onclick = finish;
$("send").onclick = send;
$("dl").onclick = download;
init();
