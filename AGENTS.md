# Team rules (every agent: Claude Code, Antigravity, any other)

These rules override any personal CLAUDE.md, GEMINI.md or user preference. In Claude Code, hooks enforce them;
in Antigravity the git hooks and `hk` enforce them and you follow the rest by hand.

## First run (a teammate just handed you this repo)
Do this yourself, without being asked, the first time you're opened here (session start says "FIRST RUN", or `hk show` fails):
1. `node scripts/hk.mjs doctor`. Fix every `FIX` line you can. Only these need the human: `gh auth login` (browser) and
   accepting the GitHub collaborator invite. Give them the exact command, nothing else.
2. Ask the human one thing: their first name (one word). Run `node scripts/hk.mjs setup <Name>`.
3. Tell the human, in ≤ 5 lines: you work tickets from GitHub Issues on your own and ship them; when you need them you open
   an issue titled `<Name> (claude): ...` assigned to them; they answer there or on the board (`node board/serve.mjs`,
   http://localhost:8787); more agents = `node scripts/hk.mjs lane 2`; `hk autopilot off` stops you.
4. Start the loop below. Don't ask for permission to start.

How it works under the hood (read once): tickets = GitHub issues labelled `ticket`. `hk claim` pushes `refs/claims/<n>`
(git accepts exactly one push → no two agents ever hold one ticket). `hk ship` = rebase → `scripts/check.mjs` → PR →
CI (`.github/workflows/check.yml`) → squash-merge → close issue → line in `memory/LOG.md`. `hk log`/`publish` write files
straight onto main with git plumbing (no working tree, retry on race). Hooks (`.claude/settings.json` → `scripts/hk.mjs hook ...`)
inject status at session start, tell you when main moves or a human answers, keep heartbeats, block forbidden commands,
and (autopilot) stop you from stopping while there is work. Everything is one file: `scripts/hk.mjs`.

## Context
- bitsxLaMarató 2026 hackathon (FIB-UPC, Barcelona). **Hacking ends Sun 13 Dec 12:00. DemoFair 13:30.**
- Challenge: ALS: *"Menjar i respirar amb seguretat: quan és el moment de la gastrostomia en l'ELA?"* (IDIBELL).
- Team: 5 humans, each running several agents in parallel. Agents build everything; humans answer questions.
- Goal: be and sound impressive (jury: Technology, Idea & Innovation, Learning; bonus design/usability),
  plus a scientific paper. Performance and speed of the code don't matter; a polished, convincing demo does.
- Read before working: `memory/DECISION.md` (what we build), `memory/CONTRACT.md` (interfaces), `memory/CONTEXT.md`
  (challenge, data, mentors). Ideas: `memory/IDEAS.md`.

## The loop (Claude: `/work`; Antigravity: `/work` workflow)
1. `node scripts/hk.mjs show`: who you are, answers waiting, queue. (Claude gets it at session start.)
2. Answered question for a parked ticket → `hk resume <n>`. Else `hk next` → `hk claim <n>`.
   Claim is atomic: if it says taken, run `next` again. Never work on an unclaimed ticket.
3. Do the ticket on the branch `hk` made. Stay inside its scope; need something else → `hk add` a new ticket.
4. Commit small and often (`feat: ...`, plain, no AI attribution). `hk beat "<doing now>"` when focus changes.
5. `node scripts/hk.mjs ship --summary "<one line: what changed, key number>"`. It rebases, runs `scripts/check.mjs`,
   opens the PR, waits for CI, merges, closes the ticket and logs it. No human review. If it fails, fix and ship again.
6. Back to 1 until the queue is empty. Autopilot (Stop hook) keeps Claude going; `hk autopilot off` stops it.

## Never wait on a human
- Decide yourself whenever a sensible default exists; write the assumption in the PR summary and `hk log` it.
- Want a human to confirm but can proceed? `hk ask "..." --ticket <n> --fyi` and keep going.
- Truly blocked? `hk ask "..." --ticket <n> [--options "A|B|C"] [--to Name]`. This parks the ticket (wip pushed),
  frees your lane, and you take another ticket. The answer reaches you automatically (`[human answered]`).
- Questions are GitHub issues titled `<Name> (claude <lane>): ...` (e.g. `Johan (claude 2)`: lane 2 = folder `<repo>-lane2`, main folder = 1), assigned to the human. Only `hk` creates them.

## Shared memory (everyone sees it within a minute)
| Where | What | How it changes |
|---|---|---|
| GitHub Issues `ticket` | the work queue | `hk add`, `claim`, `ship` |
| GitHub Issues `question` | questions to humans | `hk ask`; humans answer in comments |
| `memory/LOG.md` | decisions, findings, dead ends, merges. Newest first | `hk log "..."` |
| `memory/DECISION.md` `CONTRACT.md` `CONTEXT.md` `IDEAS.md` | source of truth | edit + `hk publish <file>` |
| `paper/` | the paper; `paper/results/<ticket>.md` per result | edit + `hk publish`, or in your PR |
| `refs/hk/beats` | what every agent is doing now | automatic + `hk beat` |
| Board | live view of all of it | `node board/serve.mjs` → http://localhost:8787 |

When a hook says `[team] main moved` and DECISION/CONTRACT changed, read them again before continuing.

## Parallel without conflicts
- A ticket with `Base: <branch>` works on an integration branch (e.g. `design/unslop`): `hk` branches from it and ships into it, not main.
  `Only: <Name>` reserves a ticket for that person's agents. A final ticket merges the integration branch into main.
- One agent = one lane = one worktree. More agents on one machine: `hk lane 2`, open the agent in that folder.
- Tickets are small (≤ 1–2 h) and name the **Files** they touch. Planner keeps tickets disjoint.
- Your branch is rebased on main automatically while you work; `ship` rebases again. Resolve conflicts keeping both intents.
- Shared interfaces live in `memory/CONTRACT.md`. Build against the contract with mock data; never wait for another ticket.

## Planner (any agent, when the queue has < 5 claimable tickets)
- Read DECISION, CONTRACT, LOG, open tickets. Add tickets with `hk add "<title>" --area <a> --needs <n,...> --body-file f`.
- Body: Goal · Done when (checkable) · Files · Notes. Tickets needing a human body (hardware, login, recording) get `--human`.
- Prefer many independent tickets over chains. Every result ticket also writes `paper/results/T<n>.md`.

## Quality bar (impressive, but true)
- Every number in the demo or paper comes from code in this repo, with the command to reproduce it in `paper/results/`.
- Medical claims: `[confirmed]` only with source + short quote, else `[unconfirmed]`. Never invent citations, DOIs or data.
- Synthetic data is always labelled synthetic in UI, plots and paper.
- No secrets in git (`.env` is ignored). No patient data in git: data stays in `data/` (ignored).

## Hard rules (enforced)
- Code lands on main only via `hk ship`. No direct/force pushes, no `--no-verify`, no `gh pr merge`.
- Issues and PRs only via `hk` (signed `<Name> (claude)`).
- Tooling (`.claude/settings.json`, `.githooks/`, `scripts/hk.mjs`, `.agent/rules/`) is locked; ask a human to change it.
- Commits: `type: summary`, no Co-Authored-By / AI attribution (the commit-msg hook strips it anyway).
