import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("audit_numbers", ROOT / "scripts" / "audit_numbers.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def values(text):
    return [v for _, _, v, _ in audit.extract(text)]


def test_norm_compares_values_not_spellings():
    assert audit.norm("0.80") == audit.norm("0.8") == "0.8"
    assert audit.norm("9,751") == "9751"
    assert audit.norm("120") == "120"
    assert audit.norm("1,000.50") == "1000.5"


def test_extract_handles_percent_ranges_and_separators():
    assert values("AUC 0.77–0.83 and 57.6% of 9,751 patients") == ["0.77", "0.83", "57.6", "9751"]


def test_small_integers_are_prose_not_results():
    assert values("5 people, 3 minutes, 9 slides, 10 questions") == ["10"]


def test_identifiers_dates_code_urls_and_list_markers_are_not_numbers():
    text = ("11. **Question** about T166 and q12 in S0001, see #215.\n"
            "Run `node scripts/demo_check.mjs 5173` at 13:30 on 13 Dec at http://localhost:5173/x1234 and https://a.b/c/2024\n"
            "```\nfenced 987654\n```\n")
    assert values(text) == []


def test_line_numbers_survive_blanked_code_blocks():
    text = "intro\n```\nx 4321\n```\nthe median was 432 days\n"
    assert [(n, v) for n, _, v, _ in audit.extract(text)] == [(5, "432")]


def test_results_numbers_reads_every_file(tmp_path):
    (tmp_path / "T1.md").write_text("AUC 0.85 on 1,679 patients", encoding="utf-8")
    (tmp_path / "T2.md").write_text("gain +0.047 (95% CI 0.032-0.059)", encoding="utf-8")
    known = audit.results_numbers(tmp_path)
    assert {"0.85", "1679", "0.047", "0.032", "0.059"} <= known


def test_audit_flags_a_number_no_results_file_states(tmp_path):
    known = {"0.81", "0.71", "9751"}
    page = tmp_path / "PITCH.md"
    page.write_text("Updating gives 0.81 vs 0.72 on 9,751 patients.\nSecond line, all fine: 0.71.\n", encoding="utf-8")
    bad = audit.audit([page], known, root=tmp_path)
    assert [(line, raw) for _, line, raw, _ in bad] == [(1, "0.72")]


def test_allowlist_and_european_thousands(tmp_path):
    page = tmp_path / "lay.md"
    page.write_text("Dades de 9.751 persones, any 2026.\n", encoding="utf-8")
    assert audit.audit([page], {"9751"}, root=tmp_path) == []
    assert audit.audit([page], set(), root=tmp_path)[0][2] == "9.751"


def test_latex_extract_handles_thousands_comments_citations_and_lengths():
    tex = (
        "\\documentclass[10pt,twocolumn]{article}\n"
        "\\usepackage[margin=0.75in]{geometry}\n"
        "\\begin{document}\n"
        "% comment with fake number 99999\n"
        "PRO-ACT has 9{,}751 patients (95\\% CI 0.77--0.83)~\\cite{lizio2026}.\n"
        "\\includegraphics[width=0.85\\textwidth]{figures/km.png}\n"
        "Spacing 1.6em and 6pt ignored; \\multicolumn{12}{l}{header}.\n"
        "\\end{document}\n"
    )
    found = audit.extract(tex, latex=True)
    assert [(n, raw, v) for n, raw, v, _ in found] == [
        (5, "9{,}751", "9751"),
        (5, "95", "95"),
        (5, "0.77", "0.77"),
        (5, "0.83", "0.83"),
    ]


def test_latex_audit_flags_unsourced_number(tmp_path):
    tex = tmp_path / "paper.tex"
    tex.write_text(
        "\\documentclass[10pt]{article}\n"
        "\\begin{document}\n"
        "Cohort of 9{,}751 patients had AUC 0.99.\n"
        "\\end{document}\n",
        encoding="utf-8",
    )
    bad = audit.audit([tex], {"9751"}, root=tmp_path)
    assert [(line, raw) for _, line, raw, _ in bad] == [(3, "0.99")]


def test_public_texts_pass_the_audit():
    """The real texts and paper/main.tex on main: every number is in a results file."""
    files = [ROOT / f for f in audit.DEFAULT_FILES]
    assert (ROOT / "paper/main.tex") in files
    assert audit.audit(files, audit.results_numbers()) == []
