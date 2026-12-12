---
description: Planner - turn DECISION/CONTRACT into small parallel tickets
---
Act as the Planner from `AGENTS.md`.
1. `node scripts/hk.mjs show`; read `memory/DECISION.md`, `memory/CONTRACT.md`, `memory/LOG.md`, open tickets (`gh issue list --label ticket`).
2. If CONTRACT is missing what tickets need to work independently (data schema, API, file layout), update it first and `hk publish memory/CONTRACT.md`.
3. Add 5–12 tickets with `node scripts/hk.mjs add "<title>" --area <a> [--needs n,m] --body-file <tmp file>`:
   body = Goal · Done when (checkable) · Files · Notes. Disjoint Files. Prefer no `--needs`: build against the contract with mocks.
   Include paper/demo/polish tickets. Tickets a human must do physically get `--human`.
4. `hk log "plan: <n> tickets added: <areas>"`. Then start `/work`.
