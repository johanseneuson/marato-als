// Compile paper/main.tex to paper/main.pdf with tectonic if installed, else latexmk. Run: node paper/build.mjs
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const paper = dirname(fileURLToPath(import.meta.url));
const root = resolve(paper, "..");
const has = (cmd) => spawnSync(cmd, ["--version"], { stdio: "ignore" }).status === 0;

// Fail the build if any number in paper/main.tex has no source in paper/results/*.md.
const venvPy = [".venv/Scripts/python.exe", ".venv/bin/python"].map((p) => join(root, p)).find((p) => existsSync(p));
const py = process.env.PYTHON || venvPy || (process.platform === "win32" ? "python" : "python3");
if (spawnSync(py, [join(root, "scripts", "audit_numbers.py"), join(paper, "main.tex")], { cwd: root, stdio: "inherit" }).status !== 0) {
  console.error("Number audit failed for paper/main.tex; aborting PDF build.");
  process.exit(1);
}
// Also look in ~/tools/tectonic (where the Windows zip from the tectonic releases page was unpacked on one laptop).
const local = join(process.env.USERPROFILE || process.env.HOME || "", "tools", "tectonic", process.platform === "win32" ? "tectonic.exe" : "tectonic");
const tectonic = has("tectonic") ? "tectonic" : has(local) ? local : null;
const [cmd, args] = tectonic
  ? [tectonic, ["--outdir", "build", "main.tex"]]
  : ["latexmk", ["-pdf", "-interaction=nonstopmode", "-halt-on-error", "-outdir=build", "main.tex"]];
if (!has(cmd)) {
  console.error("Install tectonic or a LaTeX distribution with latexmk.");
  process.exit(1);
}
mkdirSync(join(paper, "build"), { recursive: true });
if (spawnSync(cmd, args, { cwd: paper, stdio: "inherit" }).status !== 0) process.exit(1);
copyFileSync(join(paper, "build", "main.pdf"), join(paper, "main.pdf"));
console.log("wrote paper/main.pdf");
