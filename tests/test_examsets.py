"""Exam sets: pages as blocks (text, solver, convert), kept through renumbering and removed with the question."""

import pytest

from physix import examsets


@pytest.fixture(autouse=True)
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("PHYSIX_DATA", str(tmp_path / "data"))
    return tmp_path / "data"


def _page():
    return [
        {"id": "b1", "kind": "text", "text": "Et køleskab med $K_R = 2{,}5$"},
        {"id": "b2", "kind": "solver", "session": {"rows": [{"q": "K_R", "value": "2,5"}], "target": "t"}},
        {"id": "b3", "kind": "convert", "conv": {"q": "temp", "from": "20 °C", "to": "K"}},
        {"id": "b4", "kind": "video"},  # unknown kind: dropped
        {"kind": "text", "text": "no id"},  # no id: dropped
    ]


def test_save_pages_keeps_valid_blocks_and_pages():
    set_id = examsets.create_blank("Eksamen")
    w = examsets.save_work(set_id, {
        "drafts": [{"id": "k1", "title": "Kladde 1", "text": ""}],
        "pages": {"q:1": _page(), "q:99": _page(), "d:k1": [{"id": "t", "kind": "text", "text": "noter"}], "d:nope": _page()},
    })
    assert set(w["pages"]) == {"q:1", "d:k1"}, "pages of unknown questions or drafts are dropped"
    kinds = [b["kind"] for b in w["pages"]["q:1"]]
    assert kinds == ["text", "solver", "convert"]
    assert w["pages"]["q:1"][2]["conv"] == {"q": "temp", "from": "20 °C", "to": "K"}
    assert examsets.get_set(set_id)["work"]["pages"]["d:k1"][0]["text"] == "noter"


def test_old_work_files_get_an_empty_pages_field():
    set_id = examsets.create_blank()
    w = examsets.work(set_id)
    w.pop("pages")
    examsets._write(examsets.set_dir(set_id) / "work.json", w)
    assert examsets.work(set_id)["pages"] == {}


def test_renumber_moves_the_page_and_delete_removes_it():
    set_id = examsets.create_blank()
    examsets.save_work(set_id, {"pages": {"q:1": _page()}})
    examsets.update_question(set_id, 1, new_n=7)
    pages = examsets.work(set_id)["pages"]
    assert "q:1" not in pages and pages["q:7"][0]["text"].startswith("Et køleskab")
    examsets.delete_question(set_id, 7)
    assert examsets.work(set_id)["pages"] == {}


def test_too_many_blocks_are_cut():
    set_id = examsets.create_blank()
    blocks = [{"id": f"b{i}", "kind": "text", "text": str(i)} for i in range(examsets.MAX_BLOCKS + 50)]
    w = examsets.save_work(set_id, {"pages": {"q:1": blocks}})
    assert len(w["pages"]["q:1"]) == examsets.MAX_BLOCKS


def test_pages_survive_the_http_api():
    """The UI moves old fields into pages and clears them; the API must keep the pages, or work is lost."""
    from fastapi.testclient import TestClient

    from physix.app import app

    c = TestClient(app)
    set_id = c.post("/api/examsets/blank", json={"title": "x"}).json()["id"]
    r = c.put(f"/api/examsets/{set_id}/work", json={"texts": {}, "pages": {"q:1": _page()}})
    assert r.status_code == 200
    assert [b["kind"] for b in c.get(f"/api/examsets/{set_id}").json()["work"]["pages"]["q:1"]] == ["text", "solver", "convert"]
