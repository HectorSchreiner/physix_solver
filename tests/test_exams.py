"""Every exam question with a linked solver must reproduce the stored answer."""

import pytest

from physix.core.registry import SOLVERS, load_all
from physix.exams import all_questions
from physix.verify import check_question

load_all()
LINKED = [q for q in all_questions() if q.get("solver")]


@pytest.mark.parametrize("q", LINKED, ids=[q["ref"] for q in LINKED])
def test_exam_question(q):
    status, selected, detail = check_question(q)
    assert status == "ok", f"{q['ref']}: got {selected} ({status}) {detail}"


def test_references_point_to_existing_solvers():
    for q in all_questions():
        for sid in [q.get("solver"), *(q.get("suggested") or [])]:
            if sid:
                assert sid in SOLVERS, f"{q['ref']} references unknown solver {sid}"


def test_every_question_has_category_and_options():
    from physix.categories import BY_ID

    for q in all_questions():
        assert q.get("category") in BY_ID, q["ref"]
        assert q["options"], q["ref"]
