"""Find numbers in the public texts that no results file states.

    python scripts/audit_numbers.py                 # PITCH, DEVPOST, DEMO, lay summary
    python scripts/audit_numbers.py memory/PITCH.md # one file

A number in the jury sheet, Devpost text or lay summary must come from a results file (paper/results/T*.md). This lists
every numeric token that appears in none of them, with its line, so a stale or mistyped number is found before the jury
does. Exit code 1 if anything is unexplained. Numbers are compared as values (0.8 and 0.80 are the same; thousands
separators and % signs are ignored). Integers below 10 are skipped: they are counts of things in the prose, not results.
Known harmless numbers (dates, ports, durations of the demo) are in ALLOW with the reason.

Limit: it checks that a number is stated somewhere in the results files, not that it is attached to the right claim. A
stale 0.72 that happens to be another result's value passes; read the diff of a results file when it changes.
"""
from __future__ import annotations

import argparse
import re
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / "paper" / "results"
DEFAULT_FILES = [
    "memory/PITCH.md",
    "memory/DEVPOST.md",
    "memory/DEMO.md",
    "paper/lay_summary.md",
    "paper/main.tex",
]

# value -> reason it is fine even though no results file states it
ALLOW = {
    "2026": "year of the hackathon",
    "2024": "year of a cited paper", "2025": "year of a cited paper", "2023": "year of a cited paper",
    "2017": "year of a cited paper", "2015": "year of a cited paper", "2012": "year of a cited paper",
    "2009": "year of a cited paper", "2011": "year of a cited paper", "2019": "year of a cited paper",
    "5173": "dev server port", "8000": "API port", "8787": "board port", "5176": "NeckSense port", "5174": "NeckSense port",
    "13": "Sunday 13 Dec", "12": "12 Dec / noon deadline",
}

# parts of a line that are not results: removed before looking for numbers
NOISE = [
    re.compile(r"```.*?```", re.S),                    # code fences
    re.compile(r"`[^`\n]*`"),                          # inline code (commands, paths, ports)
    re.compile(r"https?://\S+"),                       # URLs
    re.compile(r"#\d+"),                               # issue and PR numbers
    re.compile(r"^[ \t]*\d+[.)](?=\s)", re.M),            # numbered list markers ("11. **Question**")
    re.compile(r"\b\d{1,2}:\d{2}\b"),                  # clock times
    re.compile(r"\b\d{1,2}\s+(?:Dec|Sat|Sun)\w*", re.I),  # dates
    re.compile(r"(?:localhost|127\.0\.0\.1)\S*"),      # hosts and ports
]
LATEX_NOISE = [
    re.compile(r"\A.*?(?=\\begin\{document\})", re.S),               # preamble (documentclass, geometry, author spacing)
    re.compile(r"(?<!\\)%[^\n]*"),                                    # LaTeX comments (preserve \%)
    re.compile(r"\\(?:cite\w*|ref|eqref|pageref|label|includegraphics(?:\[[^\]]*\])?|multicolumn|bibliographystyle|bibliography)\{[^}]*\}"),
    re.compile(r"(?<![\w.])\d+(?:\.\d+)?(?:\\(?:text|column|line)width|(?:pt|em|ex|in|cm|mm|bp|sp|pc)\b)"),  # TeX lengths
]
NUMBER = re.compile(r"(?<![\w.])(\d{1,3}(?:(?:,|\{,\})\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\w])")


EUROPEAN_THOUSANDS = re.compile(r"\d{1,3}(?:\.\d{3})+")  # "9.751" in the Catalan and Spanish texts means 9,751


def norm(raw: str) -> str | None:
    """Canonical value of a numeric token, or None if it is not a plain number."""
    try:
        d = Decimal(raw.replace("{,}", "").replace(",", ""))
    except InvalidOperation:
        return None
    text = format(d.normalize(), "f")
    return text


def tokens(text: str) -> set[str]:
    """Normalised numbers in a results file (also the bare digits of identifiers like T166 are harmless extras)."""
    out = set()
    for m in re.finditer(r"(?<![\w.])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)", text):
        v = norm(m.group(1))
        if v is not None:
            out.add(v)
    return out


def extract(text: str, *, latex: bool = False) -> list[tuple[int, str, str, str]]:
    """(line number, raw token, normalised value, line text) for every checked number in a text."""
    patterns = (LATEX_NOISE + NOISE) if latex else NOISE
    for pattern in patterns:
        # blank out, keeping newlines so line numbers survive
        text = pattern.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), text)
    found = []
    for n, line in enumerate(text.splitlines(), 1):
        for m in NUMBER.finditer(line):
            raw = m.group(1)
            v = norm(raw)
            if v is None:
                continue
            if "." not in v and int(v) < 10:  # prose counts ("5 people", "3 minutes"), not results
                continue
            found.append((n, raw, v, line))
    return found


def results_numbers(folder: Path = RESULTS) -> set[str]:
    out: set[str] = set()
    for f in sorted(folder.glob("*.md")):
        out |= tokens(f.read_text(encoding="utf-8"))
    return out


def audit(files: list[Path], known: set[str], root: Path = ROOT) -> list[tuple[str, int, str, str]]:
    """(file, line, number, context) for every number that is neither in a results file nor in ALLOW."""
    bad = []
    for f in files:
        content = f.read_text(encoding="utf-8")
        original = content.splitlines()
        for n, raw, v, _ in extract(content, latex=f.suffix.lower() == ".tex"):
            readings = {v}
            if EUROPEAN_THOUSANDS.fullmatch(raw):  # 9.751 may be nine thousand seven hundred fifty-one
                readings.add(norm(raw.replace(".", "")))
            if readings & (known | ALLOW.keys()):
                continue
            ctx = original[n - 1].strip()
            i = ctx.find(raw)
            ctx = ctx[max(0, i - 40): i + 40] if i >= 0 else ctx[:80]
            bad.append((str(f.relative_to(root)) if f.is_absolute() and root in f.parents else str(f), n, raw, ctx))
    return bad


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="*", help=f"default: {', '.join(DEFAULT_FILES)}")
    args = ap.parse_args(argv)
    files = [Path(f) if Path(f).is_absolute() else ROOT / f for f in (args.files or DEFAULT_FILES)]
    missing = [f for f in files if not f.exists()]
    if missing:
        print("missing:", ", ".join(str(f) for f in missing))
        return 1
    known = results_numbers()
    bad = audit(files, known)
    total = sum(len(extract(f.read_text(encoding="utf-8"), latex=f.suffix.lower() == ".tex")) for f in files)
    print(f"{len(known)} numbers in paper/results/*.md; checked {total} "
          f"numbers in {len(files)} files")
    for file, line, raw, ctx in bad:
        print(f"{file}:{line:<4} {raw:>10}   ...{ctx}...")
    print(f"\n{'FAIL' if bad else 'PASS'}: {len(bad)} number(s) not stated in any results file")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
