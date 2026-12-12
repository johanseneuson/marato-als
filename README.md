# ALS Compass · bitsxLaMarató 2026

**At every ALS clinic visit: feeding tube or breathing support, which comes first, and when.**

From routine visit data (ALSFRS-R, weight, lung function), ALS Compass forecasts the gastrostomy window and the
non-invasive ventilation window, with uncertainty and the chance that breathing comes first. It updates them at every
visit and explains what moved them. A 60-second neck movement test on any phone or laptop camera (or AirPods) sends its
result to the clinic screen live, shown next to the forecast (it is not a model input); a simulated month of passive AirPods monitoring shows when to ask for that test.

- **Real data:** trained and tested on PRO-ACT (9,751 patients, 84,890 visits). At follow-up visits, updating beats a
  once-only model: C-index 0.81 vs 0.72 (nutrition) and 0.78 vs 0.70 (breathing) on held-out patients. Which comes
  first: AUC 0.80 (0.77–0.83) ([T7](paper/results/T7.md), [T8](paper/results/T8.md), [T71](paper/results/T71.md),
  [T72](paper/results/T72.md)).
- **Run it:** `node scripts/dev.mjs` → http://localhost:5173 (neck test at `/necksense/`). On a phone:
  `cloudflared tunnel --url http://localhost:5173`. Check the whole stack: `node scripts/demo_check.mjs`.
- **Read more:** demo script [memory/DEMO.md](memory/DEMO.md) · write-up [memory/DEVPOST.md](memory/DEVPOST.md) ·
  paper [paper/](paper/) · sources [memory/LITERATURE.md](memory/LITERATURE.md)

Research prototype, not a medical device. Demo patients are synthetic. Built at the hackathon by 5 humans running many
AI agents in parallel (34 merged pull requests in the first two hours).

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
