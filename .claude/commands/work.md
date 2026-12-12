---
description: Work the team queue (claim → build → ship) until it's empty
argument-hint: "[area]"
---
Run the loop in `AGENTS.md` ("The loop"). Area filter: `$ARGUMENTS` (any if empty).

- If session start said FIRST RUN: do AGENTS.md "First run" first.
- Resume answered parked tickets first, then `hk next $ARGUMENTS` → `hk claim`.
- Never wait on a human: decide with a logged assumption, `--fyi` question, or park with `hk ask --ticket`.
- Ship with `node scripts/hk.mjs ship --summary "..."`. Then continue with the next ticket. Autopilot keeps you going.
- One line per shipped ticket: `#n → PR #p: what changed`.
