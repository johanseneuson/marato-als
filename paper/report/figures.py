"""Figures for the final report, read from the tables in paper/results/. Run: python paper/report/figures.py"""
import re
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
RESULTS = HERE.parent / "results"
BLUE, ORANGE, AQUA, GREY = "#2a78d6", "#eb6834", "#1baf7a", "#77756e"
plt.rcParams.update({"font.size": 9, "axes.spines.top": False, "axes.spines.right": False, "pdf.fonttype": 42})


def rows(name, start, end=None):
    text = (RESULTS / name).read_text().split(start, 1)[1]
    text = text.split(end, 1)[0] if end else text
    return [[c.strip() for c in line.strip("|").split("|")] for line in text.splitlines() if line.startswith("|")]


def num(cell):
    return float(re.match(r"-?[\d.]+", cell).group())


def models():
    ml = [r for r in rows("T247.md", "## Result (REAL PRO-ACT)", "## Result (SYNTHETIC") if r[0] in ("nutrition", "niv")]
    rule = [r for r in rows("T166.md", "## Result, PRO-ACT", "Pooled rows") if r[0] in ("nutrition", "niv")]
    fig, axes = plt.subplots(1, 2, figsize=(6.6, 2.9), sharey=True)
    for ax, outcome, title in zip(axes, ("nutrition", "niv"), ("Nutritional milestone", "Respiratory (NIV) milestone")):
        mine = [r for r in ml if r[0] == outcome]
        series = [
            ("Weibull, re-run at each visit (ours)", [num(r[3]) for r in mine], BLUE, "o", "-"),
            ("Gradient-boosted Cox", [num(r[7]) for r in mine], AQUA, "^", "-"),
            ("Cox, first visit only", [num(r[4]) for r in mine], ORANGE, "s", "-"),
            ("Threshold rule (no fitting)", [num(r[5]) for r in rule if r[0] == outcome], GREY, "x", "--"),
        ]
        for label, values, colour, marker, line in series:
            ax.plot([0, 6, 12], values, label=label, color=colour, marker=marker, linestyle=line, lw=1.8, ms=5)
        ax.set_title(title, fontsize=9)
        ax.set_xticks([0, 6, 12])
        ax.set_xlabel("Months after first visit")
        ax.grid(axis="y", color="#e6e5e0", lw=0.6)
    axes[0].set_ylabel("C-index (held-out patients)")
    axes[0].set_ylim(0.55, 0.9)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=2, frameon=False)
    fig.tight_layout(rect=(0, 0.17, 1, 1))
    fig.savefig(HERE / "models.pdf")


def voice():
    def table(start, end):
        return {r[0]: r for r in rows("T254.md", start, end)}

    hubert = table("### HuBERT base", "### wav2vec")
    wav2vec = table("### wav2vec", "Plain reading")
    fig, axes = plt.subplots(1, 2, figsize=(6.6, 1.9), sharey=True)
    for ax, task, title in zip(axes, ("als_vs_healthy", "impaired_swallowing_in_als"),
                               ("ALS vs healthy control", "Impaired swallowing within ALS")):
        for y, (row, col, colour) in enumerate([(wav2vec, 4, AQUA), (hubert, 4, BLUE), (hubert, 2, GREY)]):
            auc, lo, hi = map(float, re.findall(r"\d\.\d+", row[task][col])[:3])
            ax.errorbar(auc, y, xerr=[[auc - lo], [hi - auc]], fmt="o", color=colour, capsize=3)
            ax.annotate(f"{auc:.2f}", (auc, y), xytext=(0, 6), textcoords="offset points", ha="center")
        ax.set_title(title, fontsize=9)
        ax.set_xlim(0.5, 0.9)
        ax.set_ylim(-0.5, 2.6)
        ax.set_xlabel("Cross-validated AUC (95% CI)")
        ax.axvline(0.5, color="#bbb", lw=0.8)
    axes[0].set_yticks([0, 1, 2], ["wav2vec 2.0", "HuBERT", "Syllable features"])
    fig.tight_layout()
    fig.savefig(HERE / "voice.pdf")


models()
voice()
