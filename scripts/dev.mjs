// Run the whole demo: API on :8000 and app on :5173. Sets up what is missing first.
//   node scripts/dev.mjs          (add --lan so a phone on the same network can reach the app and the API)
// From a fresh clone it creates .venv, installs Python and app packages, builds the synthetic cohort and model, and
// downloads MediaPipe for the offline webcam test. Every step that needs the internet is skipped, not fatal, when offline.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const lan = process.argv.includes("--lan");
const at = (...p) => join(root, ...p);
const python = at(".venv", ...(win ? ["Scripts", "python.exe"] : ["bin", "python"]));

const run = (cmd, args, options = {}) =>
  spawnSync(cmd, args, { cwd: root, stdio: "inherit", ...options }).status === 0;
const has = (cmd) => spawnSync(cmd, ["--version"], { stdio: "ignore" }).status === 0;
const step = (text) => console.log(`\n== ${text}`);

function setupPython() {
  if (!existsSync(at("requirements.txt"))) return false;
  const uv = has("uv");
  if (!existsSync(python)) {
    step("creating .venv");
    const base = has("python3") ? "python3" : "python";
    if (!(uv ? run("uv", ["venv", ".venv"]) : run(base, ["-m", "venv", ".venv"]))) return false;
  }
  const ready = spawnSync(python, ["-c", "import fastapi, uvicorn, lifelines, pandas, pyarrow"], { cwd: root }).status === 0;
  if (ready) return true;
  step("installing Python packages");
  return uv
    ? run("uv", ["pip", "install", "--python", python, "-r", "requirements.txt"])
    : run(python, ["-m", "pip", "install", "-q", "-r", "requirements.txt"]);
}

// Without data and a model the API only serves mock forecasts, so build the synthetic ones once.
function setupModel() {
  if (!existsSync(at("core", "forecast.py"))) return;
  if (!existsSync(at("data", "processed", "synth_visits.parquet"))) {
    step("generating the synthetic cohort");
    run(python, ["-m", "core.synth"]);
  }
  const model = (name) => existsSync(at("data", "models", `forecast_${name}.pkl`));
  if (!model("proact") && !model("synth")) {
    step("training the forecast on synthetic data (about a minute)");
    run(python, ["-W", "ignore", "-m", "core.forecast", "train", "--data", "synth"], { stdio: ["ignore", "ignore", "inherit"] });
  }
}

// The webcam test works offline only with a local MediaPipe copy (sensor/web/vendor, not in git). Get it once; if there
// is no internet now, say so and carry on: the test then loads MediaPipe from the CDN, which needs internet.
function setupMediapipe() {
  if (existsSync(at("sensor", "web", "vendor", "face_landmarker.task"))) return;
  if (!existsSync(at("scripts", "vendor_mediapipe.mjs"))) return;
  step("downloading MediaPipe for the offline webcam test (about 20 MB, once)");
  const r = spawnSync(process.execPath, [at("scripts", "vendor_mediapipe.mjs")], { cwd: root, stdio: "inherit", timeout: 120000 });
  if (r.status !== 0) console.log("No internet or download failed: carrying on. The webcam test will need internet until this works (rerun the script).");
}

const children = [];
function start(name, cmd, args, cwd = root, env = {}) {
  const child = spawn(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, ...env } });
  child.on("exit", (code) => {
    if (!stopping) console.error(`\n${name} stopped (exit ${code}).`);
  });
  children.push(child);
}

let stopping = false;
function stop() {
  stopping = true;
  for (const child of children) child.kill();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

if (existsSync(at("api", "main.py")) && setupPython()) {
  setupModel();
  start("API", python, ["-m", "api.main", ...(lan ? ["--host", "0.0.0.0"] : [])]);
} else {
  console.log("No API to start (api/ or Python missing): the app will use its offline demo data.");
}

if (existsSync(at("sensor", "web", "serve.mjs"))) {
  setupMediapipe();
  start("NeckSense", process.execPath, [at("sensor", "web", "serve.mjs")], undefined, { PORT: process.env.NECKSENSE_PORT || "5176" });
}

if (existsSync(at("app", "package.json"))) {
  const vite = at("app", "node_modules", "vite", "bin", "vite.js");
  if (!existsSync(vite)) {
    step("installing app packages");
    run("npm", ["install"], { cwd: at("app"), shell: win });
  }
  if (existsSync(vite)) start("App", process.execPath, [vite, ...(lan ? ["--host"] : [])], at("app"));
}

if (!children.length) {
  console.error("Nothing to start.");
  process.exit(1);
}

step("running (Ctrl+C stops everything)");
console.log("App  http://localhost:5173\nAPI  http://localhost:8000/api/health\nNeckSense  http://localhost:5173/necksense/");
if (lan) {
  const ips = Object.values(networkInterfaces()).flat().filter((i) => i.family === "IPv4" && !i.internal);
  if (!ips.length) console.log("\nNo network address found: connect to Wi-Fi or a phone hotspot, then run again with --lan.");
  for (const i of ips) {
    console.log(`\nPhone on the same network (${i.address}):`);
    console.log(`  NeckSense iPhone app, API base URL:  http://${i.address}:8000`);
    console.log(`  Dashboard in the phone browser:      http://${i.address}:5173   (webcam test needs https: use the tunnel for it)`);
  }
  console.log("\nA venue Wi-Fi often blocks device-to-device traffic: if the phone can't connect, use a phone hotspot.");
}
