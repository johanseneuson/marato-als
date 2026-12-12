// Run the whole demo: API on :8000 and app on :5173. Sets up what is missing first.
//   node scripts/dev.mjs          (add --lan so a phone on the same network can reach the API, for NeckSense)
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
  start("NeckSense", process.execPath, [at("sensor", "web", "serve.mjs")], undefined, { PORT: process.env.NECKSENSE_PORT || "5176" });
}

if (existsSync(at("app", "package.json"))) {
  const vite = at("app", "node_modules", "vite", "bin", "vite.js");
  if (!existsSync(vite)) {
    step("installing app packages");
    run("npm", ["install"], { cwd: at("app"), shell: win });
  }
  if (existsSync(vite)) start("App", process.execPath, [vite], at("app"));
}

if (!children.length) {
  console.error("Nothing to start.");
  process.exit(1);
}

step("running (Ctrl+C stops everything)");
console.log("App  http://localhost:5173\nAPI  http://localhost:8000/api/health\nNeckSense  http://localhost:5173/necksense/");
if (lan) {
  const ips = Object.values(networkInterfaces()).flat().filter((i) => i.family === "IPv4" && !i.internal);
  for (const i of ips) console.log(`Phone: set the API base URL to http://${i.address}:8000`);
}
