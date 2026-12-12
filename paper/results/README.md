# Results

One file per result: `T<ticket>.md` with: claim, number(s), command to reproduce, commit, data (real/synthetic), figure path.

## Check every headline number
`python scripts/repro.py` re-runs the analyses on PRO-ACT (and VOC-ALS when its recordings are present), prints each
number next to the published one and exits 1 on a mismatch. `--data synth` only checks that the analyses run. It writes no
figures or models.
