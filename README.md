# ALS Compass · bitsxLaMarató 2026

Forecasting, visit by visit, when a person with ALS will need a feeding tube (gastrostomy) and when they'll need breathing support,
and which comes first. Built by 5 humans running many AI agents in parallel.

## Humans: setup (2 min, once)
```bash
gh auth login        # once, if you aren't logged in to GitHub CLI
gh repo clone johanseneuson/marato-als && cd marato-als
claude               # or open the folder in Antigravity
```
Then just say **"set me up"**. The agent reads AGENTS.md, checks your machine (`hk doctor`), asks your first name,
configures everything and starts working. Open the live board with `node board/serve.mjs` → http://localhost:8787.
Needs Node 18+, git, GitHub CLI; Python via `uv`.

## Humans: your whole job
- Keep the board open. **Answer questions** in the "Needs a human" column (or on the GitHub issue). That's it.
- Start agents: `claude` in the repo → `/work`. Antigravity: open the folder → run the `work` workflow.
- More agents on one machine: `node scripts/hk.mjs lane 2` → open the agent in the folder it prints.
- Steer: `/plan` (adds tickets from `memory/DECISION.md`), or just tell your agent "add a ticket for …".

## How it works
| Problem | Solution |
|---|---|
| Two agents take the same ticket | Claim = push of `refs/claims/<n>`. Git accepts exactly one; the loser gets "taken" and picks the next. |
| Someone waits on someone | Tickets build against `memory/CONTRACT.md` + mocks. Blocked on a human → ticket is parked, agent takes another. |
| Humans as bottleneck | Questions are GitHub issues `Johan (claude): …` assigned to you; your answer reaches the agent automatically. |
| Code review | None. `hk ship` = rebase → `scripts/check.mjs` → PR → CI green → squash-merge → close → log. |
| Falling behind main | Hooks fetch main every 30 s and rebase clean branches automatically. |
| Shared memory | `memory/` on main (written via plumbing, no conflicts), GitHub issues, live heartbeats, the board. |
| Rules drifting | Claude Code hooks block forbidden commands (direct pushes, raw `gh issue create`, AI attribution, editing tooling). Git hooks do the same for Antigravity. |

Rules for agents: [AGENTS.md](AGENTS.md). CLI: `node scripts/hk.mjs help`.
