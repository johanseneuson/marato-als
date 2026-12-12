#!/usr/bin/env node
// hk: team coordination for many agents working at once.
//   GitHub Issues  = ticket queue and questions for humans
//   refs/claims/N  = atomic lock per ticket (a git push either wins or is rejected: no races)
//   memory/ on main = shared memory, written straight to main with retry (never touches your working tree)
//   refs/hk/beats  = live heartbeats of every agent (what it's doing now)
// Run `node scripts/hk.mjs help` for commands.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// ---------- basics ----------
const AGENT = process.env.HK_AGENT || (process.env.CLAUDECODE ? "claude" : "antigravity");
const TAG_RE = /^\s*\**\s*[\p{L}][\p{L} .'-]* \((claude|antigravity|agent)( [\w-]+)?\)/u;
const STALE_MIN = 30;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const run = (cmd, args, o = {}) =>
  execFileSync(cmd, args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1e8, windowsHide: true, ...o });
const git = (a, o) => run("git", a, o).trim();
const gitRaw = (a, o) => run("git", a, o);
const gh = (a, o) => run("gh", a, o).trim();
const ghJson = (a) => JSON.parse(gh(a) || "null");
const tryDo = (f, d = null) => { try { return f(); } catch { return d; } };
const errText = (e) => `${e?.stderr || ""}${e?.stdout || ""}${e?.message || ""}`;
function fail(msg) { console.error(`hk: ${msg}`); process.exit(1); }
const nowIso = () => new Date().toISOString();

const ROOT = tryDo(() => git(["rev-parse", "--show-toplevel"]));
if (!ROOT) fail("not inside the git repo");
const COMMON = path.resolve(ROOT, git(["rev-parse", "--git-common-dir"], { cwd: ROOT }));
const STATE = path.join(COMMON, "hk");
fs.mkdirSync(STATE, { recursive: true });
const LANE = path.basename(ROOT);
const g = (a, o = {}) => git(a, { cwd: ROOT, ...o });

const readJson = (p, d) => tryDo(() => JSON.parse(fs.readFileSync(p, "utf8")), d);
const writeJson = (p, v) => { const t = `${p}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(v, null, 2)); fs.renameSync(t, p); };
const laneFile = path.join(STATE, `lane-${LANE}.json`);
const lane = () => readJson(laneFile, {});
const setLane = (patch) => writeJson(laneFile, { ...lane(), ...patch });

function me(required = true) {
  const m = readJson(path.join(STATE, "me.json"), null);
  if (!m && required) fail("who are you? Run once: node scripts/hk.mjs setup <YourFirstName>");
  return m;
}
// Each lane (worktree) is one agent: main folder = 1, <repo>-laneK = K. So "Johan (claude 2)".
const AGENT_ID = (LANE.match(/-lane(\w+)$/) || [, "1"])[1];
const prefix = () => `${me().name} (${AGENT} ${AGENT_ID})`;
const repoSlug = () => {
  const url = g(["remote", "get-url", "origin"]);
  const m = url.match(/github\.com[:/]([^/]+\/[^/.]+?)(\.git)?$/);
  if (!m) fail(`origin is not a GitHub repo: ${url}`);
  return m[1];
};

// ---------- args ----------
const argv = process.argv.slice(2);
const cmd = argv.shift() || "help";
const flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) {
    const k = a.slice(2);
    if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) flags[k] = argv[++i]; else flags[k] = true;
  } else pos.push(a);
}

// ---------- remote state ----------
function fetchMain(timeout = 20000) {
  return tryDo(() => { g(["fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"], { timeout }); return true; }, false);
}
const mainSha = () => tryDo(() => g(["rev-parse", "origin/main"]));

// Commit files straight onto a remote ref without touching any working tree. Retries when someone pushed first.
function pushFiles(remoteRef, msg, edit, tries = 8) {
  const track = `refs/hk-remote/${remoteRef.replace(/[^\w]/g, "_")}`;
  for (let i = 1; i <= tries; i++) {
    let base = null;
    try { g(["fetch", "--quiet", "origin", `+${remoteRef}:${track}`], { timeout: 20000 }); base = g(["rev-parse", track]); } catch { base = null; }
    const get = (p) => (base ? tryDo(() => gitRaw(["show", `${base}:${p}`], { cwd: ROOT })) : null);
    const changes = edit(get);
    if (!changes || !Object.keys(changes).length) return base;
    const idx = path.join(STATE, `index-${process.pid}-${i}`);
    const env = { ...process.env, GIT_INDEX_FILE: idx };
    try {
      if (base) g(["read-tree", base], { env }); else g(["read-tree", "--empty"], { env });
      for (const [p, c] of Object.entries(changes)) {
        if (c === null) g(["update-index", "--force-remove", p], { env });
        else {
          const blob = git(["hash-object", "-w", "--stdin"], { cwd: ROOT, input: c });
          g(["update-index", "--add", "--cacheinfo", `100644,${blob},${p}`], { env });
        }
      }
      const tree = g(["write-tree"], { env });
      if (base && tree === g(["rev-parse", `${base}^{tree}`])) return base;
      const commit = g(["commit-tree", tree, ...(base ? ["-p", base] : []), "-m", msg]);
      g(["push", "--quiet", "origin", `${commit}:${remoteRef}`], { timeout: 30000 });
      if (remoteRef === "refs/heads/main") fetchMain();
      return commit;
    } catch (e) {
      if (!/reject|fetch first|non-fast-forward|cannot lock|stale info|failed to update/i.test(errText(e))) throw e;
      sleep(300 + Math.random() * 1200 * i);
    } finally { fs.rmSync(idx, { force: true }); }
  }
  fail(`could not write ${remoteRef} after ${tries} tries (network?)`);
}
const pushMain = (msg, edit) => pushFiles("refs/heads/main", msg, edit);

function appendLog(line) {
  const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(5, 16);
  pushMain(`log: ${line.slice(0, 60)}`, (get) => {
    const cur = get("memory/LOG.md") || "# Log\n\nNewest first. One line per decision, finding or merge.\n\n";
    const [head, ...rest] = cur.split(/\n(?=- )/);
    return { "memory/LOG.md": `${head.trimEnd()}\n- ${stamp} · ${prefix()}: ${line.replace(/\n/g, " ")}\n${rest.join("\n")}`.replace(/\n{3,}/g, "\n\n") };
  });
}

// ---------- tickets (GitHub issues) ----------
function issues(label, state = "all") {
  return ghJson(["issue", "list", "--label", label, "--state", state, "--limit", "300",
    "--json", "number,title,state,labels,assignees,body,updatedAt,comments"]) || [];
}
const labelsOf = (i) => i.labels.map((l) => l.name);
const areaOf = (i) => (labelsOf(i).find((l) => l.startsWith("area:")) || "area:-").slice(5);
// Optional ticket lines: "Base: <branch>" (work branches from and merges into that integration branch instead of main),
// "Only: <Name>" (only that person's agents may claim it).
const baseOf = (i) => ((i.body || "").match(/^Base:\s*(\S+)/im)?.[1] || "main");
const onlyOf = (i) => (i.body || "").match(/^Only:\s*([\p{L}'-]+)/imu)?.[1] || null;
function fetchBase(base, timeout = 20000) {
  if (base === "main") return fetchMain(timeout);
  return tryDo(() => { g(["fetch", "--quiet", "origin", `+refs/heads/${base}:refs/remotes/origin/${base}`], { timeout }); return true; }, false);
}
const laneBase = () => lane().base || "main";
const needsOf = (i) => [...((i.body || "").match(/^Needs:(.*)$/im)?.[1] || "").matchAll(/#(\d+)/g)].map((m) => +m[1]);
function claims() {
  const out = {};
  const ls = tryDo(() => g(["ls-remote", "origin", "refs/claims/*"], { timeout: 20000 }), "");
  for (const l of ls.split("\n")) { const m = l.match(/^(\w+)\s+refs\/claims\/(\d+)$/); if (m) out[m[2]] = m[1]; }
  return out;
}
function claimable(all, area) {
  const closed = new Set(all.filter((i) => i.state === "CLOSED").map((i) => i.number));
  const held = claims();
  return all.filter((i) => i.state === "OPEN" && !held[i.number] &&
    !labelsOf(i).some((l) => ["doing", "blocked", "human"].includes(l)) &&
    needsOf(i).every((n) => closed.has(n)) && (!area || areaOf(i) === area) &&
    (!onlyOf(i) || onlyOf(i).toLowerCase() === (me(false)?.name || "").toLowerCase()))
    .sort((a, b) => a.number - b.number);
}
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").slice(0, 30).replace(/-+$/, "");
const ticketOfBranch = (b) => +((b || "").match(/(?:^|\/)t(\d+)-/)?.[1] || 0) || null;
const branch = () => tryDo(() => g(["symbolic-ref", "--short", "-q", "HEAD"]), "") || "";
const dirty = () => g(["status", "--porcelain"]).length > 0;
const comment = (n, text) => gh(["issue", "comment", String(n), "--body", `**${prefix()}:** ${text}`]);

function ensureLabels() {
  const want = { ticket: "1d76db", doing: "fbca04", blocked: "d93f0b", question: "c5def5", decision: "5319e7", human: "0e8a16", paper: "bfd4f2" };
  const have = new Set((ghJson(["label", "list", "--limit", "200", "--json", "name"]) || []).map((l) => l.name));
  for (const [n, c] of Object.entries(want)) if (!have.has(n)) tryDo(() => gh(["label", "create", n, "--color", c]));
  return have;
}
function ensureArea(area) { tryDo(() => gh(["label", "create", `area:${area}`, "--color", "ededed"])); }

function idleLane() {
  if (!fetchMain()) return;
  if (dirty()) return;
  g(["switch", "--quiet", "--detach", "origin/main"]);
  setLane({ base: "main" });
}

// ---------- heartbeats ----------
const BEATS = "refs/hk/beats";
function beat(text, tries = 4) {
  const b = branch();
  const t = ticketOfBranch(b);
  return tryDo(() => pushFiles(BEATS, "beat", (get) => {
    const cur = tryDo(() => JSON.parse(get("beats.json")), {}) || {};
    cur[`${me().name} · ${LANE}`] = { who: prefix(), lane: LANE, ticket: t, branch: b, text: (text || "").slice(0, 160), at: nowIso() };
    return { "beats.json": JSON.stringify(cur, null, 1) };
  }, tries), null);
}
function readBeats() {
  tryDo(() => g(["fetch", "--quiet", "origin", `+${BEATS}:refs/hk-remote/beats`], { timeout: 15000 }));
  return tryDo(() => JSON.parse(gitRaw(["show", "refs/hk-remote/beats:beats.json"], { cwd: ROOT })), {}) || {};
}

// ---------- questions ----------
function myQuestions(state = "all") {
  const m = me();
  return issues("question", state).filter((i) => i.title.startsWith(`${m.name} (`));
}
function answersOf(q) {
  const human = q.comments.filter((c) => !TAG_RE.test(c.body));
  const ticked = [...(q.body || "").matchAll(/^- \[x\] (.+)$/gim)].map((m) => m[1]);
  return { human, ticked, answered: human.length > 0 || ticked.length > 0 || q.state === "CLOSED" };
}
const ticketOfQuestion = (q) => +((q.body || "").match(/^Ticket: #(\d+)/m)?.[1] || 0) || null;

// ---------- commands ----------
const C = {};

C.help = () => console.log(`hk: team workflow (details: AGENTS.md)
  doctor                       check this machine: node, gh login, repo access, identity, hooks, python
  setup <Name>                 once per person/machine: identity, git hooks, labels
  show                         status: you, your tickets, answers waiting, queue, log
  next [area]                  first claimable ticket
  claim <n>                    take ticket n (atomic). Creates branch <you>/t<n>-slug from main
  ask "<question>" [--ticket n] [--to Name] [--options "a|b|c"] [--fyi]
                               question for a human as a GitHub issue "<You> (claude): ..."
                               --ticket parks that ticket (wip pushed) so you can take another
  inbox                        answers from humans to your questions
  resume <n>                   continue a parked ticket once its question is answered
  ship                         rebase, check, PR, wait CI, merge, close ticket, log. The only way code lands
  add "<title>" --area a [--needs 3,5] [--body text|--body-file f] [--human]
  log "<line>"                 one line to memory/LOG.md on main (decisions, findings, dead ends)
  publish <paths...>           push memory/, paper/, context files straight to main
  beat "<doing now>"           heartbeat shown on the board
  release <n>                  give a ticket back
  lane <k>                     new worktree ../<repo>-lane<k> for one more parallel agent
  autopilot on|off             keep working until the queue is empty (default on)
  state                        JSON for the board`);

C.setup = () => {
  const name = pos[0];
  if (!name || !/^[\p{L}][\p{L}'-]*$/u.test(name)) fail("usage: setup <YourFirstName> (one word, how teammates call you)");
  const login = gh(["api", "user", "--jq", ".login"]);
  writeJson(path.join(STATE, "me.json"), { name, login });
  if (!tryDo(() => g(["config", "user.email"]))) {
    const id = gh(["api", "user", "--jq", ".id"]);
    g(["config", "user.email", `${id}+${login}@users.noreply.github.com`]);
  }
  if (!tryDo(() => g(["config", "user.name"]))) g(["config", "user.name", name]);
  g(["config", "core.hooksPath", ".githooks"]);
  g(["config", "pull.rebase", "true"]);
  g(["config", "rebase.autoStash", "true"]);
  ensureLabels();
  pushMain(`team: add ${name}`, (get) => {
    const team = tryDo(() => JSON.parse(get("memory/team.json")), {}) || {};
    if (team[name] === login) return {};
    team[name] = login;
    return { "memory/team.json": JSON.stringify(team, null, 2) + "\n" };
  });
  console.log(`hk: you are ${name} (@${login}). Agents here sign as "${name} (claude)" / "${name} (antigravity)". Git hooks on.`);
};

C.doctor = () => {
  const rows = [];
  const chk = (name, ok, fix) => rows.push(`${ok ? "OK  " : "FIX "} ${name}${ok ? "" : `  → ${fix}`}`);
  const major = +process.versions.node.split(".")[0];
  chk(`node ${process.versions.node}`, major >= 18, "install Node 18+ (https://nodejs.org)");
  const ghOk = tryDo(() => gh(["auth", "status"]) !== null, false);
  chk("GitHub CLI logged in", ghOk, "human runs: gh auth login   (browser login; agent can't do it)");
  const login = ghOk ? tryDo(() => gh(["api", "user", "--jq", ".login"])) : null;
  const access = login ? tryDo(() => gh(["api", `repos/${repoSlug()}`, "--jq", ".permissions.push"]), "false") === "true" : false;
  chk(`push access to ${repoSlug()}`, access, `Johan must invite @${login || "<you>"} (Settings → Collaborators), then accept the email invite`);
  chk("identity (hk setup)", !!me(false), "ask your human for their first name, then: node scripts/hk.mjs setup <Name>");
  chk("git hooks active", tryDo(() => g(["config", "core.hooksPath"])) === ".githooks", "node scripts/hk.mjs setup <Name>");
  chk("git user.email", !!tryDo(() => g(["config", "user.email"])), "node scripts/hk.mjs setup <Name>");
  chk("python (uv or python)", !!(tryDo(() => run("uv", ["--version"])) || tryDo(() => run("python", ["--version"])) || tryDo(() => run("python3", ["--version"]))), "install uv: https://docs.astral.sh/uv/");
  console.log(rows.join("\n"));
  if (rows.some((r) => r.startsWith("FIX"))) process.exitCode = 1;
};

C.show = (opts = {}) => {
  const m = me(false);
  const online = fetchMain();
  const all = tryDo(() => issues("ticket"), []);
  const out = [];
  if (!m) out.push("!! FIRST RUN on this machine. Before anything else follow AGENTS.md \"First run\": run `node scripts/hk.mjs doctor`, ask your human for their first name, run `node scripts/hk.mjs setup <Name>`, then explain the workflow to them in 5 lines and start /work.");
  out.push(`== hk · lane ${LANE} · ${m ? prefix() : "?"} · main @ ${(mainSha() || "?").slice(0, 7)}${online ? "" : " (offline)"} · branch ${branch() || "(detached)"}`);
  if (m) {
    const mine = all.filter((i) => i.state === "OPEN" && i.assignees.some((a) => a.login === m.login) && labelsOf(i).includes("doing"));
    const qs = tryDo(() => myQuestions("all"), []);
    const ready = qs.filter((q) => answersOf(q).answered && ticketOfQuestion(q) && all.find((t) => t.number === ticketOfQuestion(q) && labelsOf(t).includes("blocked")));
    if (ready.length) out.push("ANSWERED (resume these first):", ...ready.map((q) => `  #${ticketOfQuestion(q)} ← answer on #${q.number}: ${answersOf(q).human.map((c) => c.body).concat(answersOf(q).ticked).join(" | ").slice(0, 200)}  → hk resume ${ticketOfQuestion(q)}`));
    const waiting = qs.filter((q) => q.state === "OPEN" && !answersOf(q).answered);
    if (waiting.length) out.push(`WAITING ON HUMANS: ${waiting.map((q) => `#${q.number}`).join(" ")}`);
    if (mine.length) out.push("YOURS IN PROGRESS:", ...mine.map((i) => `  #${i.number} ${i.title}${labelsOf(i).includes("blocked") ? " [parked]" : ""}`));
  }
  const ready = claimable(all);
  out.push(`QUEUE (${ready.length} claimable, ${all.filter((i) => i.state === "OPEN").length} open):`,
    ...ready.slice(0, 8).map((i) => `  #${i.number} [${areaOf(i)}] ${i.title}`));
  const log = tryDo(() => gitRaw(["show", "origin/main:memory/LOG.md"], { cwd: ROOT }), "") || "";
  const lines = log.split("\n").filter((l) => l.startsWith("- ")).slice(0, 6);
  if (lines.length) out.push("LOG (latest):", ...lines.map((l) => `  ${l.slice(2, 200)}`));
  const auto = lane().autopilot !== false;
  out.push(`AUTOPILOT ${auto ? "on: keep taking tickets until the queue is empty (hk autopilot off to stop)" : "off"}`);
  out.push("RULES (enforced by hooks): code lands only via `hk ship` · questions only via `hk ask` (titled \"Name (claude): ...\") · never wait on a human: park + take another ticket · log decisions with `hk log`.");
  setLane({ seenMain: mainSha() });
  const text = out.join("\n");
  if (opts.hook) return text;
  console.log(text);
};

C.next = () => {
  fetchMain();
  const r = claimable(issues("ticket"), pos[0]);
  if (!r.length) return console.log(`No claimable ticket${pos[0] ? ` in ${pos[0]}` : ""}. Check \`hk inbox\`, or add tickets for what's missing.`);
  const i = r[0];
  console.log(`#${i.number} [${areaOf(i)}] ${i.title}\n→ node scripts/hk.mjs claim ${i.number}`);
};

C.claim = () => {
  const n = +pos[0]; if (!n) fail("usage: claim <n>");
  const m = me();
  const cur = ticketOfBranch(branch());
  if (cur && cur !== n) fail(`you're on ticket #${cur}. Ship it, park it (hk ask --ticket ${cur}), or release it first.`);
  if (dirty()) fail("working tree has uncommitted changes; commit or stash them first");
  const i = ghJson(["issue", "view", String(n), "--json", "number,title,state,labels,body"]);
  if (i.state !== "OPEN") fail(`#${n} is closed`);
  if (labelsOf(i).includes("human")) fail(`#${n} is a human task`);
  if (onlyOf(i) && onlyOf(i).toLowerCase() !== m.name.toLowerCase()) fail(`#${n} is reserved for ${onlyOf(i)}'s agents`);
  const base = baseOf(i);
  const tree = git(["mktree"], { cwd: ROOT, input: "" });
  const lock = g(["commit-tree", tree, "-m", `claim #${n} by ${prefix()} lane ${LANE} at ${nowIso()}`]);
  try { g(["push", "--quiet", "origin", `${lock}:refs/claims/${n}`], { timeout: 30000 }); }
  catch (e) {
    if (/reject|already exists|fetch first|non-fast-forward|stale/i.test(errText(e))) fail(`#${n} was just taken by someone else. Run: node scripts/hk.mjs next`);
    throw e;
  }
  tryDo(() => gh(["issue", "edit", String(n), "--add-label", "doing", "--add-assignee", m.login]));
  if (!fetchBase(base)) fail(`base branch ${base} not found on origin`);
  const b = `${slug(m.name)}/t${n}-${slug(i.title)}`;
  g(["switch", "--quiet", "-c", b, `origin/${base}`]);
  setLane({ base });
  tryDo(() => comment(n, `claimed, working on branch \`${b}\` (lane ${LANE}).`));
  beat(`claimed #${n}`);
  console.log(`Claimed #${n}: ${i.title}\nBranch ${b} (from ${base}). Work, commit, then: node scripts/hk.mjs ship\n\n${i.body || ""}`);
};

C.release = () => {
  const n = +pos[0] || ticketOfBranch(branch()); if (!n) fail("usage: release <n>");
  tryDo(() => g(["push", "--quiet", "origin", `:refs/claims/${n}`]));
  tryDo(() => gh(["issue", "edit", String(n), "--remove-label", "doing", "--remove-label", "blocked", "--remove-assignee", me().login]));
  tryDo(() => comment(n, `released. ${flags.reason || ""}`));
  if (ticketOfBranch(branch()) === n) { if (dirty()) fail("released, but your tree is dirty; commit or discard before switching"); idleLane(); }
  console.log(`Released #${n}.`);
};

C.ask = () => {
  const q = pos.join(" ").trim(); if (!q) fail('usage: ask "<question>" [--ticket n] [--to Name] [--options "a|b"] [--fyi]');
  const m = me();
  const team = tryDo(() => JSON.parse(gitRaw(["show", "origin/main:memory/team.json"], { cwd: ROOT })), {}) || {};
  const to = flags.to ? team[flags.to] || fail(`unknown person ${flags.to}; team: ${Object.keys(team).join(", ")}`) : m.login;
  const t = flags.ticket ? +flags.ticket : null;
  const opts = flags.options ? String(flags.options).split("|").map((o) => `- [ ] ${o.trim()}`).join("\n") : "";
  const title = `${prefix()}: ${q.length > 90 ? q.slice(0, 87) + "..." : q}`;
  const body = [
    t ? `Ticket: #${t}` : "Ticket: none", "",
    `**${prefix()}** asks${flags.fyi ? " (FYI: I'm proceeding with my stated assumption; answer to correct me)" : ""}:`, "", q, "",
    opts ? `Options (tick one):\n${opts}\n` : "",
    flags.context ? `Context:\n${flags.context}\n` : "",
    "---", "_Answer with a comment (or tick a box). Closing the issue also counts. The agent picks it up automatically._",
  ].join("\n");
  const labels = ["question", ...(opts ? ["decision"] : [])];
  const url = gh(["issue", "create", "--title", title, "--body", body, "--assignee", to, ...labels.flatMap((l) => ["--label", l])]);
  const qn = +url.match(/(\d+)$/)[1];
  if (t && !flags.fyi) {
    if (ticketOfBranch(branch()) === t) {
      if (dirty()) { g(["add", "-A"]); g(["commit", "--quiet", "-m", `wip: #${t} parked on question #${qn}`]); }
      tryDo(() => g(["push", "--quiet", "-u", "origin", "HEAD"]));
      idleLane();
    }
    tryDo(() => gh(["issue", "edit", String(t), "--add-label", "blocked"]));
    tryDo(() => comment(t, `parked: waiting on #${qn}.`));
    console.log(`Asked #${qn} (${url}). Ticket #${t} parked; your lane is free. Take another: node scripts/hk.mjs next`);
  } else console.log(`Asked #${qn} (${url}). Keep going${flags.fyi ? " with your assumption" : ""}.`);
};

C.inbox = (opts = {}) => {
  const qs = myQuestions("all");
  const seen = new Set(lane().seenAnswers || []);
  const out = [];
  for (const q of qs) {
    const a = answersOf(q);
    if (!a.answered) continue;
    const key = `${q.number}:${a.human.length}:${a.ticked.join(",")}:${q.state}`;
    if (opts.newOnly && seen.has(key)) continue;
    seen.add(key);
    const t = ticketOfQuestion(q);
    out.push(`#${q.number}${t ? ` (ticket #${t})` : ""} "${q.title.replace(TAG_RE, "").replace(/^:\s*/, "")}" → ${[...a.ticked.map((x) => `[x] ${x}`), ...a.human.map((c) => c.body)].join(" | ").slice(0, 400) || "(closed without comment)"}${t ? `  → hk resume ${t}` : ""}`);
  }
  setLane({ seenAnswers: [...seen].slice(-300) });
  if (opts.hook) return out.join("\n");
  console.log(out.length ? out.join("\n") : "No answers yet.");
};

C.resume = () => {
  const n = +pos[0]; if (!n) fail("usage: resume <n>");
  const cur = ticketOfBranch(branch());
  if (cur && cur !== n) fail(`you're on #${cur}; ship or park it first`);
  if (dirty()) fail("commit or stash first");
  g(["fetch", "--quiet", "origin"]);
  const base = baseOf(ghJson(["issue", "view", String(n), "--json", "body"]));
  setLane({ base });
  const rb = g(["branch", "-r", "--list", `origin/*/t${n}-*`]).split("\n").map((s) => s.trim()).filter(Boolean)[0];
  if (rb) {
    const lb = rb.replace(/^origin\//, "");
    if (tryDo(() => g(["rev-parse", "--verify", "-q", lb]))) g(["switch", "--quiet", lb]); else g(["switch", "--quiet", "-c", lb, "--track", rb]);
    if (tryDo(() => g(["rebase", "--quiet", `origin/${base}`]), false) === false) { tryDo(() => g(["rebase", "--abort"])); console.log(`note: conflicts with ${base}; resolve at ship time`); }
  } else { const m = me(); const i = ghJson(["issue", "view", String(n), "--json", "title"]); g(["switch", "--quiet", "-c", `${slug(m.name)}/t${n}-${slug(i.title)}`, `origin/${base}`]); }
  tryDo(() => gh(["issue", "edit", String(n), "--remove-label", "blocked"]));
  const answers = myQuestions("all").filter((q) => ticketOfQuestion(q) === n)
    .map((q) => `#${q.number}: ${[...answersOf(q).ticked, ...answersOf(q).human.map((c) => c.body)].join(" | ") || "(closed)"}`);
  tryDo(() => comment(n, "resumed."));
  console.log(`Resumed #${n} on ${branch()}.\nAnswers:\n${answers.join("\n") || "(none)"}`);
};

C.add = () => {
  const title = pos.join(" ").trim(); if (!title || !flags.area) fail('usage: add "<title>" --area <a> [--needs 3,5] [--body text|--body-file f] [--human]');
  ensureArea(flags.area);
  let body = flags["body-file"] ? fs.readFileSync(flags["body-file"], "utf8") : flags.body || "";
  if (flags.needs) body = `Needs: ${String(flags.needs).split(",").map((x) => `#${x.trim().replace("#", "")}`).join(" ")}\n\n${body}`;
  body += `\n\n_Created by ${prefix()}._`;
  const labels = ["ticket", `area:${flags.area}`, ...(flags.human ? ["human"] : []), ...(flags.paper ? ["paper"] : [])];
  const url = gh(["issue", "create", "--title", title, "--body", body, ...labels.flatMap((l) => ["--label", l])]);
  console.log(url);
};

C.log = () => { const l = pos.join(" ").trim(); if (!l) fail('usage: log "<line>"'); appendLog(l); console.log("logged"); };

C.publish = () => {
  if (!pos.length) fail("usage: publish <paths...>");
  const ok = /^(memory|paper|context)\//;
  const files = pos.map((p) => path.relative(ROOT, path.resolve(p)).replace(/\\/g, "/"));
  for (const f of files) if (!ok.test(f)) fail(`${f}: only memory/, paper/ and context/ go straight to main; code goes through hk ship`);
  const base = tryDo(() => g(["merge-base", "HEAD", "origin/main"]));
  pushMain(`docs: publish ${files.join(", ").slice(0, 60)}`, (get) => {
    const ch = {};
    for (const f of files) {
      const remote = get(f);
      const known = base ? tryDo(() => gitRaw(["show", `${base}:${f}`], { cwd: ROOT })) : null;
      if (remote !== null && known !== null && remote !== known && !flags.force) fail(`${f} changed on main since you branched. git fetch && git rebase origin/main, merge your edit, publish again.`);
      ch[f] = fs.readFileSync(path.join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
    }
    return ch;
  });
  console.log(`published ${files.length} file(s) to main`);
};

C.beat = () => { console.log(beat(pos.join(" ")) ? "beat" : "beat failed (offline?)"); setLane({ lastBeat: Date.now() }); };

C.lane = () => {
  const k = pos[0] || String(Date.now() % 1000);
  const dir = path.resolve(path.join(COMMON, ".."), "..", `${path.basename(path.resolve(COMMON, ".."))}-lane${k}`);
  fetchMain();
  g(["worktree", "add", "--quiet", "--detach", dir, "origin/main"]);
  console.log(`New lane: ${dir}\nOpen another agent there (cd "${dir}"; claude) and run /work.`);
};

C.autopilot = () => { setLane({ autopilot: pos[0] !== "off", stopBlocks: 0 }); console.log(`autopilot ${pos[0] !== "off" ? "on" : "off"} for lane ${LANE}`); };

C.ship = () => {
  const b = branch(); const n = ticketOfBranch(b);
  if (!n) fail("not on a ticket branch (<you>/t<n>-slug). Claim a ticket first.");
  if (dirty()) fail("uncommitted changes: commit them first (small, plain message)");
  const issue = ghJson(["issue", "view", String(n), "--json", "title,body"]);
  const base = baseOf(issue);
  for (let round = 1; round <= 4; round++) {
    fetchMain(); fetchBase(base);
    if (tryDo(() => g(["rebase", "--quiet", `origin/${base}`]), false) === false)
      fail(`rebase on ${base} hit conflicts. Resolve them (keep both sides' intent), \`git add\` + \`git rebase --continue\`, then ship again.`);
    if (g(["rev-list", "--count", `origin/${base}..HEAD`]) === "0") fail(`nothing to ship: no commits on top of ${base}`);
    console.log("· checks (node scripts/check.mjs)");
    const chk = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check.mjs")], { cwd: ROOT, stdio: "inherit", windowsHide: true });
    if (chk.status !== 0) fail("checks failed. Fix, commit, ship again.");
    g(["push", "--quiet", "--force-with-lease", "-u", "origin", "HEAD"], { timeout: 60000 });
    const head = g(["rev-parse", "HEAD"]);
    let pr = ghJson(["pr", "list", "--head", b, "--state", "open", "--json", "number"])?.[0]?.number;
    if (!pr) {
      const body = `Closes #${n}\n\n${flags.summary || flags.s || ""}\n\nShipped by **${prefix()}** via \`hk ship\` (auto-merge after CI).`;
      const url = gh(["pr", "create", "--base", base, "--head", b, "--title", `#${n} ${issue.title}`, "--body", body]);
      pr = +url.match(/(\d+)$/)[1];
    }
    console.log(`· PR #${pr}, waiting for CI`);
    let bucket = "";
    for (let t = 0; t < 120; t++) {
      const cs = tryDo(() => ghJson(["pr", "checks", String(pr), "--json", "name,bucket"]), []) || [];
      if (cs.length && cs.every((c) => ["pass", "skipping"].includes(c.bucket))) { bucket = "pass"; break; }
      if (cs.some((c) => ["fail", "cancel"].includes(c.bucket))) { bucket = "fail"; break; }
      if (!cs.length && t > 12) { bucket = "pass"; break; } // no CI configured
      sleep(10000);
    }
    if (bucket !== "pass") fail(`CI ${bucket || "timed out"} on PR #${pr}. See: gh pr checks ${pr} / gh run view --log-failed. Fix, commit, ship again.`);
    try {
      gh(["pr", "merge", String(pr), "--squash", "--match-head-commit", head]);
    } catch (e) {
      console.log(`· merge refused (${errText(e).split("\n")[0]}); main moved, retrying`);
      continue;
    }
    tryDo(() => g(["push", "--quiet", "origin", `:refs/claims/${n}`]));
    tryDo(() => g(["push", "--quiet", "origin", `:${b}`]));
    tryDo(() => gh(["issue", "close", String(n), "--reason", "completed"]));
    tryDo(() => gh(["issue", "edit", String(n), "--remove-label", "doing"]));
    idleLane();
    tryDo(() => g(["branch", "-q", "-D", b]));
    appendLog(`merged #${n} ${issue.title} (PR #${pr}${base !== "main" ? ` into ${base}` : ""})${flags.summary ? ` — ${flags.summary}` : ""}`);
    beat(`shipped #${n}`);
    return console.log(`Shipped #${n} (PR #${pr}). Lane is back on main. Next: node scripts/hk.mjs next`);
  }
  fail("could not merge after 4 rounds; check the PR on GitHub");
};

C.state = () => {
  fetchMain();
  const tickets = issues("ticket"), questions = issues("question");
  const held = claims();
  const prs = tryDo(() => ghJson(["pr", "list", "--state", "all", "--limit", "25", "--json", "number,title,state,mergedAt,headRefName,author"]), []);
  const ci = tryDo(() => ghJson(["run", "list", "--branch", "main", "--limit", "1", "--json", "conclusion,status,displayTitle,createdAt"])?.[0], null);
  const log = tryDo(() => gitRaw(["show", "origin/main:memory/LOG.md"], { cwd: ROOT }), "") || "";
  const decision = tryDo(() => gitRaw(["show", "origin/main:memory/DECISION.md"], { cwd: ROOT }), "") || "";
  const team = tryDo(() => JSON.parse(gitRaw(["show", "origin/main:memory/team.json"], { cwd: ROOT })), {}) || {};
  const commits = tryDo(() => g(["log", "origin/main", "-25", "--format=%h%x09%an%x09%cI%x09%s"]).split("\n").map((l) => { const [h, a, d, s] = l.split("\t"); return { h, a, d, s }; }), []);
  const strip = (i) => ({ number: i.number, title: i.title, state: i.state, labels: labelsOf(i), area: areaOf(i), needs: needsOf(i),
    assignees: i.assignees.map((a) => a.login), updatedAt: i.updatedAt, claimed: !!held[i.number],
    answered: answersOf(i).answered, answer: [...answersOf(i).ticked, ...answersOf(i).human.map((c) => c.body)].join(" | ").slice(0, 300),
    ticket: ticketOfQuestion(i), body: (i.body || "").slice(0, 600) });
  console.log(JSON.stringify({ repo: repoSlug(), now: nowIso(), main: mainSha(), tickets: tickets.map(strip), questions: questions.map(strip),
    beats: readBeats(), prs, ci, log: log.split("\n").filter((l) => l.startsWith("- ")).slice(0, 40).map((l) => l.slice(2)), decision, team, commits }));
};

// ---------- hooks (Claude Code) ----------
const hookIn = () => tryDo(() => JSON.parse(fs.readFileSync(0, "utf8")), {}) || {};
const ctx = (event, text) => { if (text) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } })); };

function watch() {
  const L = lane(); const now = Date.now(); const out = [];
  if (now - (L.lastFetch || 0) > 30000) {
    setLane({ lastFetch: now });
    const before = L.seenMain;
    if (fetchMain(8000)) {
      const after = mainSha();
      if (before && after && before !== after) {
        const files = tryDo(() => g(["diff", "--name-only", before, after]).split("\n").filter(Boolean), []);
        const subj = tryDo(() => g(["log", "--format=  %s", `${before}..${after}`, "-8"]), "");
        out.push(`[team] main moved (${files.length} files):\n${subj}`);
        if (files.some((f) => /^(AGENTS\.md|memory\/(DECISION|CONTRACT)\.md)$/.test(f))) out.push("[team] DECISION/CONTRACT/AGENTS changed: read them from origin/main now (git show origin/main:<file>) and adapt your work.");
        // keep this lane current: idle lanes follow main, clean ticket branches rebase
        if (!dirty() && !fs.existsSync(path.join(g(["rev-parse", "--git-dir"]), "rebase-merge"))) {
          const b = branch();
          if (!b) tryDo(() => g(["switch", "--quiet", "--detach", "origin/main"]));
          else if (b === "main") tryDo(() => g(["merge", "--quiet", "--ff-only", "origin/main"]));
          else if (ticketOfBranch(b)) {
            const lb = laneBase();
            if (lb === "main") {
              if (tryDo(() => g(["rebase", "--quiet", "origin/main"]), false) === false) { tryDo(() => g(["rebase", "--abort"])); out.push("[team] your branch conflicts with main; you'll resolve it at `hk ship`."); }
              else out.push("[team] your branch was rebased onto the new main automatically.");
            }
          }
        }
      }
      setLane({ seenMain: after });
    }
  }
  if (me(false) && now - (L.lastInbox || 0) > 60000) {
    setLane({ lastInbox: now });
    const a = tryDo(() => C.inbox({ hook: true, newOnly: true }), "");
    if (a) out.push(`[human answered]\n${a}\nIf it unblocks a parked ticket: finish or park your current one, then hk resume <n>.`);
  }
  return out.join("\n");
}

const DENY = [
  [/\bgh\s+issue\s+(create|comment|edit|close|reopen|delete|transfer|lock)\b/, "Issues go through hk so they are signed \"<Name> (claude)\": node scripts/hk.mjs ask|add|release|resume."],
  [/\bgh\s+pr\s+(create|merge|close|comment|review|edit|ready)\b/, "Code lands only through: node scripts/hk.mjs ship"],
  [/\bgh\s+api\b.*(-X|--method)\s*(POST|PATCH|PUT|DELETE)/i, "Write calls to the GitHub API are reserved to hk."],
  [/\bgh\s+api\b.*\s-(f|F)\s/, "Write calls to the GitHub API are reserved to hk."],
  [/\bgit\b[^\n;&|]*\bpush\b[^\n;&|]*(\s(-f|--force)\b|--force-with-lease|--no-verify|\+[\w/]|:\s*$|\s:[\w/]|--delete|\s-d\b|\bmain\b|refs\/(claims|hk))/, "Direct pushes to main, force pushes and ref deletes are blocked. Use hk ship / hk publish / hk log."],
  [/--no-verify\b|\bcore\.hooksPath\b|\bHUSKY=0\b/, "Git hooks can't be skipped or reconfigured."],
  [/\bgit\b[^\n]*\bcommit\b[\s\S]*(co-authored-by|generated with|🤖)/i, "No AI attribution in commits."],
  [/\bgit\s+(switch|checkout)\s+(-f\s+)?main\b/, "Don't put a lane on main. Lanes run on ticket branches or detached origin/main (hk does it)."],
  [/(\.claude[\\/]settings|\.githooks[\\/]|scripts[\\/]hk\.mjs|\.agent[\\/]rules)[^\n]*/i, null],
];
const TOOLING = /(^|[\s\\/"\'=])(\.claude[\\/]settings(\.local)?\.json|\.githooks[\\/]|scripts[\\/]hk\.mjs|\.agent[\\/]rules[\\/])/i;
const MUTATE = /(>|\bsed\s+-i|\brm\b|\bmv\b|\bcp\b|Set-Content|Out-File|Remove-Item|Move-Item|Copy-Item|\btee\b|git\s+(checkout|restore|rm)\b)/i;

function guard(inp) {
  const tool = inp.tool_name || ""; const ti = inp.tool_input || {};
  const admin = process.env.HK_ADMIN === "1";
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) {
    const f = ti.file_path || ti.notebook_path || "";
    if (!admin && TOOLING.test(f)) return "Team tooling (.claude/settings, .githooks, scripts/hk.mjs, .agent/rules) is locked so the workflow can't drift. If it's broken, ask a human: node scripts/hk.mjs ask \"...\" (a human can start the agent with HK_ADMIN=1).";
    return null;
  }
  if (!/^(Bash|PowerShell)$/.test(tool)) return null;
  const c = String(ti.command || "");
  if (/^\s*node\s+("?[^\s"]*[\\/])?scripts[\\/]hk\.mjs"?\s/.test(c + " ") && !/&&|;|\n/.test(c)) return null; // hk itself
  for (const [re, why] of DENY) {
    if (!re.test(c)) continue;
    if (why) return why;
    if (!admin && TOOLING.test(c) && MUTATE.test(c)) return "Team tooling is locked (see AGENTS.md). Ask a human via hk ask.";
  }
  return null;
}

// One planner at a time: whoever pushes refs/claims/plan-<20-min slot> first plans; the rest just stop.
function planLock(take = false) {
  const slot = Math.floor(Date.now() / 1200000);
  const ref = `refs/claims/plan-${slot}`;
  if (!take) return !tryDo(() => g(["ls-remote", "origin", ref], { timeout: 15000 }), "");
  const tree = git(["mktree"], { cwd: ROOT, input: "" });
  const lock = g(["commit-tree", tree, "-m", `planner ${prefix()} at ${nowIso()}`]);
  return tryDo(() => { g(["push", "--quiet", "origin", `${lock}:${ref}`], { timeout: 20000 }); return true; }, false);
}

function stopCheck(inp) {
  const L = lane();
  if (L.autopilot === false || !me(false)) return null;
  if ((L.stopBlocks || 0) >= 40) return null;
  const b = branch(); const t = ticketOfBranch(b);
  let reason = null;
  if (t) {
    const i = tryDo(() => ghJson(["issue", "view", String(t), "--json", "state,labels"]), null);
    if (i && i.state === "OPEN" && !labelsOf(i).includes("blocked"))
      reason = `Autopilot: ticket #${t} isn't shipped yet. Finish it and run \`node scripts/hk.mjs ship\`. If you truly need a human, \`hk ask "..." --ticket ${t}\` parks it and you take another. (Human wants you to stop? \`node scripts/hk.mjs autopilot off\`.)`;
  } else {
    const ans = tryDo(() => C.inbox({ hook: true }), "");
    const all = tryDo(() => issues("ticket"), []);
    const parked = new Set(all.filter((i) => i.state === "OPEN" && labelsOf(i).includes("blocked")).map((i) => i.number));
    const resumable = (ans || "").split("\n").map((l) => +(l.match(/hk resume (\d+)/)?.[1] || 0)).find((n) => parked.has(n));
    if (resumable) reason = `Autopilot: question answered, resume ticket #${resumable}: node scripts/hk.mjs resume ${resumable}`;
    else {
      const r = claimable(all);
      if (r.length >= 3 || (r.length && !planLock())) reason = `Autopilot: ${r.length} claimable ticket(s). Next: #${r[0].number} ${r[0].title} → node scripts/hk.mjs claim ${r[0].number}. (Stop: hk autopilot off.)`;
      else if (planLock(true)) reason = `Autopilot: the queue is ${r.length ? "almost " : ""}empty and you won the planner slot (one agent per 20 min). Act as the Planner (AGENTS.md / .claude/commands/plan.md): read DECISION, LOG, memory/*.md, paper/results and closed tickets, then add 6-12 small, disjoint tickets that move the demo, the paper and polish forward (integration, end-to-end test, demo rehearsal fixes, paper sections, figures). Then continue with /work.`;
    }
  }
  setLane({ stopBlocks: reason ? (L.stopBlocks || 0) + 1 : 0 });
  return reason;
}

C.hook = () => {
  const ev = pos[0]; const inp = hookIn();
  try {
    if (ev === "guard") { const why = guard(inp); if (why) { console.error(`BLOCKED by team rules: ${why}`); process.exit(2); } return; }
    if (ev === "session") return ctx("SessionStart", C.show({ hook: true }) + `\n${tryDo(() => C.inbox({ hook: true, newOnly: true }), "") || ""}`);
    if (ev === "prompt") return ctx("UserPromptSubmit", watch());
    if (ev === "post") {
      const out = watch();
      if (me(false) && Date.now() - (lane().lastBeat || 0) > 4 * 60000) {
        setLane({ lastBeat: Date.now() });
        const d = inp.tool_input?.description || inp.tool_input?.command || inp.tool_input?.file_path || inp.tool_name || "";
        beat(String(d).split("\n")[0].slice(0, 140), 1);
      }
      return ctx("PostToolUse", out);
    }
    if (ev === "stop") { const r = stopCheck(inp); if (r) console.log(JSON.stringify({ decision: "block", reason: r })); return; }
  } catch (e) { if (ev === "guard") throw e; /* hooks never break the session */ }
};

C.selftest = () => {
  const deny = ['gh issue create --title x', 'git push origin main', 'git push -f origin x', 'git push --force-with-lease',
    'git commit --no-verify -m x', 'git config core.hooksPath x', 'git commit -m "x\n\nCo-Authored-By: Claude"', 'gh pr merge 3',
    'gh api repos/a/b/issues -X POST', 'git push origin :refs/claims/3', 'echo x > .githooks/pre-push', 'git switch main'];
  const allow = ['git push -u origin HEAD', 'gh issue view 3', 'gh pr view 3', 'node scripts/hk.mjs ship', 'git commit -m "feat: x"', 'cat .githooks/pre-push', 'gh issue list'];
  let bad = 0;
  for (const c of deny) if (!guard({ tool_name: "Bash", tool_input: { command: c } })) { bad++; console.error(`should deny: ${c}`); }
  for (const c of allow) if (guard({ tool_name: "Bash", tool_input: { command: c } })) { bad++; console.error(`should allow: ${c}`); }
  if (!guard({ tool_name: "Edit", tool_input: { file_path: "C:/x/.claude/settings.json" } })) { bad++; console.error("should deny settings edit"); }
  if (guard({ tool_name: "Edit", tool_input: { file_path: "C:/x/app/main.py" } })) { bad++; console.error("should allow app edit"); }
  if (!TAG_RE.test("**Johan (claude):** hi") || !TAG_RE.test("**Johan (claude 2):** hi") || TAG_RE.test("yes, go with B")) { bad++; console.error("tag regex"); }
  if (ticketOfBranch("johan/t12-x") !== 12) { bad++; console.error("branch parse"); }
  console.log(bad ? `selftest: ${bad} failure(s)` : "selftest: ok");
  process.exit(bad ? 1 : 0);
};

if (!C[cmd]) { C.help(); process.exit(1); }
C[cmd]();
