---
trigger: always_on
---
# Team rules (always on)

Follow `AGENTS.md` at the repo root exactly. It overrides personal rules. Summary:
- Work only on tickets claimed with `node scripts/hk.mjs claim <n>`; ship only with `node scripts/hk.mjs ship`.
- Questions to humans only with `node scripts/hk.mjs ask "..." --ticket <n>`; never wait: park and take another ticket.
- You are "<Name> (antigravity)". Never run `gh issue create`, `gh pr create/merge`, `git push` to main, force pushes or `--no-verify`.
- Every ~10 tool calls run `node scripts/hk.mjs show` (you have no hooks): it tells you if main moved or a human answered.
- Run `node scripts/hk.mjs beat "<doing now>"` when your focus changes.
- Never edit `.claude/`, `.githooks/`, `scripts/hk.mjs` or this folder.
