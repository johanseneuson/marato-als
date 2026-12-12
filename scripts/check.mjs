#!/usr/bin/env node
// Merge gate. Runs locally in `hk ship` and in CI. Add checks here as the project grows; keep it under ~3 min.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skip = new Set([".git", "node_modules", ".venv", "venv", "dist", "build", "__pycache__", "data", ".next"]);
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p) : files.push(p);
  }
})(root);

let failed = 0;
const step = (name, cmd, args, opts = {}) => {
  process.stdout.write(`check: ${name} ... `);
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8", windowsHide: true, shell: process.platform === "win32" && cmd === "npm", ...opts });
  if (r.status === 0) return console.log("ok");
  failed++;
  console.log("FAIL");
  console.log(((r.stdout || "") + (r.stderr || "") + (r.error ? String(r.error) : "")).trim().split("\n").slice(-40).join("\n"));
};

// 1. tooling itself
step("hk guard selftest", process.execPath, [path.join(root, "scripts/hk.mjs"), "selftest"]);
// 2. JS syntax
for (const f of files.filter((f) => /\.(mjs|cjs)$/.test(f))) step(`syntax ${path.relative(root, f)}`, process.execPath, ["--check", f]);
// 3. Python: compiles, and tests pass if there are any
const venvPy = [".venv/Scripts/python.exe", ".venv/bin/python"].map((p) => path.join(root, p)).find((p) => fs.existsSync(p));
const py = process.env.PYTHON || venvPy || (process.platform === "win32" ? "python" : "python3");
const hasPytest = spawnSync(py, ["-c", "import pytest"], { windowsHide: true }).status === 0;
if (files.some((f) => f.endsWith(".py"))) {
  step("python compileall", py, ["-m", "compileall", "-q", "-x", "(\\.venv|node_modules|\\.git)", "."]);
  if (files.some((f) => /[\\/]test_[^\\/]+\.py$/.test(f))) {
    if (hasPytest || process.env.CI) step("pytest", py, ["-m", "pytest", "-q", "-x", "--no-header"]);
    else console.log("check: pytest skipped locally (not installed: uv pip install pytest); CI runs it");
  }
}
// 4. web app builds (if present and deps installed, always in CI)
for (const pkg of files.filter((f) => f.endsWith("package.json") && path.dirname(f) !== root)) {
  const dir = path.dirname(pkg);
  const scripts = JSON.parse(fs.readFileSync(pkg, "utf8")).scripts || {};
  if (!scripts.build) continue;
  if (!fs.existsSync(path.join(dir, "node_modules"))) {
    if (!process.env.CI) { console.log(`check: build ${path.relative(root, dir)} skipped locally (no node_modules)`); continue; }
    step(`npm ci ${path.relative(root, dir)}`, "npm", ["ci", "--no-audit", "--no-fund"], { cwd: dir });
  }
  step(`build ${path.relative(root, dir)}`, "npm", ["run", "build"], { cwd: dir });
}

console.log(failed ? `check: ${failed} failed` : "check: all green");
process.exit(failed ? 1 : 0);
