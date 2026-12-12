"""scripts/repro.py: the published numbers it checks must really be in the results files they point to."""
import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("repro", ROOT / "scripts" / "repro.py")
repro = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repro)


@pytest.mark.parametrize("key", sorted(repro.PUBLISHED))
def test_published_number_is_in_its_results_file(key):
    want, source = repro.PUBLISHED[key]
    assert (ROOT / "paper" / "results" / f"{source}.md").exists(), f"{key}: no paper/results/{source}.md"
    assert repro.stated(want, source), f"{key}: {want} is not written in paper/results/{source}.md"


def test_new_analyses_are_covered():
    sources = {source for _, source in repro.PUBLISHED.values()}
    assert {"T166", "T167", "T168", "T169", "T194", "T195", "T196"} <= sources


def test_values_have_the_format_they_are_compared_in():
    for key, (want, _) in repro.PUBLISHED.items():
        float(want)  # a plain number, so the last-digit comparison works
        assert want == want.strip(), key


def test_verdict():
    # T7 (checked in as a results file) states 0.80, 0.85 and 0.166
    assert repro.verdict("0.80", "0.80", "T7") == ""
    assert repro.verdict("0.79", "0.80", "T7") == "  <-- MISMATCH (last digit)"
    assert repro.verdict("0.70", "0.80", "T7") == "  <-- MISMATCH"
    assert repro.verdict("0.123", "0.123", "T7") == "  <-- not in results file"
    assert repro.verdict("0.167", "0.166", "T7") == "  <-- MISMATCH (last digit)"
    assert repro.verdict("0.168", "0.166", "T7") == "  <-- MISMATCH"


def test_stated_ignores_thousands_separators():
    # T78 writes "9,751 patients"
    assert repro.stated("9751", "T78")
    assert not repro.stated("9752", "T78")


def test_every_key_computed_has_a_published_entry():
    src = (ROOT / "scripts" / "repro.py").read_text(encoding="utf-8")
    import re
    keys = set(re.findall(r'put\(f?"([^"]+)"', src))
    literal = {k for k in keys if "{" not in k}
    assert literal <= set(repro.PUBLISHED), literal - set(repro.PUBLISHED)
