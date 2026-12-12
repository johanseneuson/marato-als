---
description: Take tickets from the team queue and ship them until it's empty
---
1. Run `node scripts/hk.mjs show`. If it says FIRST RUN, do AGENTS.md "First run" (doctor, ask the user's first name, setup, explain in 5 lines).
2. If an answered question unblocks a parked ticket, run `node scripts/hk.mjs resume <n>`. Otherwise `node scripts/hk.mjs next`, then `node scripts/hk.mjs claim <n>`.
3. Read `memory/DECISION.md`, `memory/CONTRACT.md` and the ticket body. Do the work inside the ticket's Files. Commit small.
4. Blocked on a human: `node scripts/hk.mjs ask "<question>" --ticket <n>` and go to step 2.
5. `node scripts/hk.mjs ship --summary "<one line>"`. If it fails, fix and ship again.
6. Run `node scripts/hk.mjs show` and go to step 2. Stop only when nothing is claimable.
