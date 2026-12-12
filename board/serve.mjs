#!/usr/bin/env node
// Live team board: node board/serve.mjs → http://localhost:8787
// Factory view of the same data: http://localhost:8787/workshop
// Refreshes from GitHub + git every 20 s. Humans can answer agent questions right from the page.
import http from "node:http";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const PORT = +(process.env.PORT || 8787);
const TOKEN = process.env.BOARD_TOKEN || "";
let state = null, err = null, busy = false;

function refresh() {
  if (busy) return; busy = true;
  execFile(process.execPath, [path.join(root, "scripts/hk.mjs"), "state"], { cwd: root, maxBuffer: 5e7, timeout: 90000, windowsHide: true }, (e, out, se) => {
    busy = false;
    if (e) { err = (se || e.message).slice(0, 500); return; }
    try { state = JSON.parse(out); err = null; } catch (x) { err = String(x); }
  });
}
refresh(); setInterval(refresh, 20000);

const body = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });
http.createServer(async (req, res) => {
  // BOARD_TOKEN set (instance exposed through a tunnel): answering, which posts to GitHub as the person
  // running the board, needs the token from the link (?t=...). Without it the board is read-only.
  const canAnswer = !TOKEN || req.headers["x-board-token"] === TOKEN;
  if (req.url === "/api/state") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ state, err, canAnswer })); }
  if (req.url === "/api/answer" && req.method === "POST") {
    if (!canAnswer) { res.statusCode = 403; return res.end("read-only board: open the link with ?t=<token>"); }
    const { number, text, close } = JSON.parse((await body(req)) || "{}");
    if (!+number || !text?.trim()) { res.statusCode = 400; return res.end("bad request"); }
    // Human answers go out un-prefixed: that is how agents tell a human answer from an agent comment.
    execFile("gh", ["issue", "comment", String(+number), "--body", text.trim()], { cwd: root, windowsHide: true }, (e) => {
      if (e) { res.statusCode = 500; return res.end(String(e.message)); }
      const done = () => { refresh(); res.end("ok"); };
      if (close) execFile("gh", ["issue", "close", String(+number)], { cwd: root, windowsHide: true }, done); else done();
    });
    return;
  }
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.end(fs.readFileSync(path.join(here, new URL(req.url, "http://x").pathname.startsWith("/workshop") ? "workshop.html" : "index.html")));
}).listen(PORT, "127.0.0.1", () => console.log(`board: http://localhost:${PORT}`));
