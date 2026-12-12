#!/usr/bin/env node
// Demo smoke test: hits the RUNNING stack the way the DemoFair demo does. Starts nothing itself.
//   node scripts/demo_check.mjs                         # http://localhost:5173 (app + its /api and /necksense proxies)
//   node scripts/demo_check.mjs https://xyz.trycloudflare.com
//   node scripts/demo_check.mjs --no-write              # skip POST /api/sensor (it attaches a reading to the demo patient)
// Prints a PASS / WARN / FAIL table; exit code 1 if anything FAILs. WARN = works, but not how we want to demo it.
const args = process.argv.slice(2);
const write = !args.includes("--no-write");
const base = (args.find((a) => !a.startsWith("--")) || "http://localhost:5173").replace(/\/+$/, "");
const rows = [];

async function req(path, body) {
  const t0 = performance.now();
  const res = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const ms = Math.round(performance.now() - t0);
  const type = res.headers.get("content-type") || "";
  const data = type.includes("json") ? await res.json() : await res.text();
  return { status: res.status, data, ms };
}

async function check(name, fn) {
  const t0 = performance.now();
  try {
    const out = (await fn()) || {};
    rows.push({ name, result: out.warn ? "WARN" : "PASS", note: out.warn || out.note || "", ms: Math.round(performance.now() - t0) });
    return out.value;
  } catch (e) {
    rows.push({ name, result: "FAIL", note: String(e.message || e).slice(0, 110), ms: Math.round(performance.now() - t0) });
    return undefined;
  }
}

const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const isNum = (x) => typeof x === "number" && Number.isFinite(x);

function checkForecast(f) {
  for (const e of ["nutrition", "niv"]) {
    const o = f[e];
    must(o && isNum(o.median_days) && isNum(o.p10_days) && isNum(o.p90_days), `${e}: median/p10/p90 missing`);
    must(o.p10_days <= o.median_days && o.median_days <= o.p90_days, `${e}: p10 <= median <= p90 violated`);
    must(Array.isArray(o.curve) && o.curve.length >= 1, `${e}: curve missing`);
    if (o.median_days === 0 && o.p90_days === 0) continue; // threshold already met: the API sends curve [[0, 0]]
    must(o.curve.length > 1, `${e}: curve has one point but the event is not met`);
    for (let i = 1; i < o.curve.length; i++) must(o.curve[i][1] <= o.curve[i - 1][1] + 1e-9, `${e}: curve not non-increasing`);
  }
  must(isNum(f.p_resp_first) && f.p_resp_first >= 0 && f.p_resp_first <= 1, "p_resp_first not in [0,1]");
  must(typeof f.summary_clinician === "string" && f.summary_clinician.length > 0, "summary_clinician missing");
}

// 1. app shell
await check("app page loads", async () => {
  const r = await req("/");
  must(r.status === 200 && /<div id="root"|<script/.test(r.data), `HTTP ${r.status}`);
  return { note: `${r.ms} ms` };
});

// 2. patients
const patients = await check("GET /api/patients", async () => {
  const r = await req("/api/patients");
  must(r.status === 200 && Array.isArray(r.data) && r.data.length > 0, `HTTP ${r.status}, ${Array.isArray(r.data) ? r.data.length : "no"} patients`);
  must(r.data.every((p) => p.synthetic === true), "a non-synthetic patient is exposed");
  return { value: r.data, note: `${r.data.length} patients, all synthetic` };
});
const pid = patients?.[0]?.patient_id;

// 3. demo patient visits
const visits = await check(`GET /api/patients/${pid ?? "?"}`, async () => {
  must(pid, "no patient id");
  const r = await req(`/api/patients/${encodeURIComponent(pid)}`);
  must(r.status === 200 && r.data.visits?.length > 0, `HTTP ${r.status}`);
  return { value: r.data.visits, note: `${r.data.visits.length} visits` };
});

// 4. forecast at visits 1..3, like the replay
const forecasts = [];
for (let k = 1; k <= Math.min(3, visits?.length ?? 0); k++) {
  await check(`forecast after visit ${k}`, async () => {
    const r = await req("/api/forecast?lang=ca", { visits: visits.slice(0, k) });
    must(r.status === 200, `HTTP ${r.status} ${JSON.stringify(r.data).slice(0, 80)}`);
    checkForecast(r.data);
    forecasts.push(r.data);
    const d = (o) => (o.median_days === 0 && o.p90_days === 0 ? "already met" : `${o.median_days} d`);
    const note = `nutrition ${d(r.data.nutrition)}, NIV ${d(r.data.niv)}, ${r.ms} ms`;
    if (r.data.model === "mock") return { warn: `mock model (train one): ${note}` };
    if (r.ms > 3000) return { warn: `slow (${r.ms} ms): ${note}` };
    return { note };
  });
}
if (forecasts.length >= 2) {
  await check("forecast moves between visits", async () => {
    const a = forecasts[0], b = forecasts[forecasts.length - 1];
    const moved = a.nutrition.median_days !== b.nutrition.median_days || a.niv.median_days !== b.niv.median_days;
    return moved ? { note: "medians change" } : { warn: "medians identical across visits (replay will look static)" };
  });
}

// 4b. the notes follow the UI language (CA/ES/EN switch)
if (visits?.length) {
  await check("notes in ca / es differ from en", async () => {
    const notes = {};
    for (const lang of ["en", "es", "ca"]) {
      const r = await req(`/api/forecast?lang=${lang}`, { visits });
      must(r.status === 200, `${lang}: HTTP ${r.status}`);
      notes[lang] = [r.data.summary_clinician, r.data.summary_family];
    }
    const same = ["es", "ca"].filter((l) => notes[l][0] === notes.en[0] || notes[l][1] === notes.en[1]);
    must(!same.length, `${same.join(", ")} notes identical to English`);
    return { note: `ca: "${notes.ca[1].slice(0, 40)}…"` };
  });
}

// 5. live sensor loop: the dashboard polls GET /api/sensor and refreshes when seq goes up
const seq0 = await check("GET /api/sensor (live poll)", async () => {
  const r = await req("/api/sensor");
  must(r.status === 200 && isNum(r.data.seq), `HTTP ${r.status}${r.status === 404 ? " (API older than #69?)" : ""}`);
  return { value: r.data.seq, note: `seq ${r.data.seq}, patient ${r.data.patient_id}` };
});

// 5b. sensor reading → attaches to the latest visit
if (write && pid) {
  await check("POST /api/sensor → latest visit", async () => {
    const sensor = { neck_peak_vel_dps: 150.5, neck_smoothness: -18.2, neck_offplane_ratio: 0.11, hold_s: 19.5 };
    const r = await req("/api/sensor", sensor);
    must(r.status === 200 && r.data.ok === true, `HTTP ${r.status}`);
    const v = await req(`/api/patients/${encodeURIComponent(pid)}`);
    const last = v.data.visits.at(-1);
    must(last.sensor && last.sensor.neck_peak_vel_dps === sensor.neck_peak_vel_dps, "reading not on the latest visit");
    return { note: "attached (restart the API to clear it)" };
  });
  if (isNum(seq0)) {
    await check("poll sees the new reading (seq + 1)", async () => {
      const r = await req("/api/sensor");
      must(r.data.seq === seq0 + 1, `seq ${seq0} → ${r.data.seq}, expected ${seq0 + 1}`);
      must(r.data.patient_id === pid, `reading went to ${r.data.patient_id}, dashboard shows ${pid}`);
      must(r.data.sensor?.neck_peak_vel_dps === 150.5, "polled sensor values differ from the POST");
      return { note: `seq ${r.data.seq}, ${r.data.received_at}` };
    });
  }
} else rows.push({ name: "POST /api/sensor", result: "SKIP", note: "--no-write", ms: 0 });

// 6. model card
await check("GET /api/model (validation page)", async () => {
  const r = await req("/api/model");
  if (r.status === 404) return { warn: "no metrics json: run python -m core.forecast train --data proact" };
  must(r.status === 200 && r.data.metrics, `HTTP ${r.status}`);
  const fig = await req(`/api/model/figure/${r.data.calibration_figure}`);
  must(fig.status === 200, `calibration figure HTTP ${fig.status}`);
  const c = r.data.metrics.nutrition.c_index;
  return r.data.synthetic ? { warn: `SYNTHETIC metrics shown (C ${c.toFixed(2)})` } : { note: `real PRO-ACT, C-index ${c.toFixed(2)}` };
});

// 6b. figures the demo and Q&A may open (served by the API from paper/figures)
await check("paper figures via /api/model/figure", async () => {
  const names = ["calibration_proact.png", "baseline_vs_dynamic_proact.png", "subgroups_proact.png",
    "order_calibration_proact.png", "flow_proact.png", "km_events_proact.png", "vocals_voc_als.png"];
  const missing = [];
  for (const n of names) if ((await req(`/api/model/figure/${n}`)).status !== 200) missing.push(n);
  must(missing.length < names.length, "no figure served (API older than #70?)");
  return missing.length ? { warn: `missing: ${missing.join(", ")}` } : { note: `${names.length} figures` };
});

// 7. NeckSense page through the app proxy
await check("NeckSense page /necksense/", async () => {
  const page = await req("/necksense/");
  must(page.status === 200 && /NeckSense/.test(page.data), `HTTP ${page.status}`);
  const js = await req("/necksense/features.mjs");
  must(js.status === 200, `features.mjs HTTP ${js.status}`);
  return { note: base.startsWith("https://") ? "https: camera allowed on phones" : "camera needs https on phones (use the tunnel)" };
});

// 8. MediaPipe for the webcam test: the local copy works with no internet at the venue, the CDN does not
await check("MediaPipe (webcam test)", async () => {
  const local = await fetch(`${base}/necksense/vendor/face_landmarker.task`, { method: "HEAD", signal: AbortSignal.timeout(8000) })
    .then((r) => r.ok, () => false);
  if (local) return { note: "local copy: works offline" };
  const r = await fetch("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs",
    { method: "HEAD", signal: AbortSignal.timeout(8000) });
  must(r.ok, `no local copy and CDN HTTP ${r.status}`);
  return { warn: "CDN only: run node scripts/vendor_mediapipe.mjs to work offline" };
});

// report
const w = Math.max(...rows.map((r) => r.name.length));
console.log(`\nDemo check against ${base}\n`);
for (const r of rows) console.log(`${r.result.padEnd(5)} ${r.name.padEnd(w)}  ${String(r.ms).padStart(5)} ms  ${r.note}`);
const fails = rows.filter((r) => r.result === "FAIL").length, warns = rows.filter((r) => r.result === "WARN").length;
console.log(`\n${fails ? "FAIL" : "PASS"}: ${rows.length - fails - warns} ok, ${warns} warn, ${fails} fail`);
process.exit(fails ? 1 : 0);
