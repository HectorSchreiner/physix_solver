"""Unit and API tests for the deterministic offline Auto analyze module."""

from __future__ import annotations

from fastapi.testclient import TestClient

from physix import analyze
from physix.app import app


def test_normalize_pdf_text_cleans_word_math_glyphs():
    raw = "En bold med massen 𝑚𝑚 = 53 g og ladning 𝑞𝑞 = 0,13 mC falder ℎ = 20 cm på 𝑡𝑡 = 0,65 s."
    out = analyze.normalize_pdf_text(raw)
    assert "m = 53 g" in out
    assert "q = 0,13 mC" in out
    assert "h = 20 cm" in out
    assert "t = 0,65 s" in out


def test_split_question_and_answers_excludes_options():
    txt = (
        "En idealgas har n = 0.0200 mol, p = 1.35 atm og V = 3.20 L.\n"
        "Hvad er temperaturen?\n"
        "A) T = 263 K\n"
        "B) T = 2630 K\n"
    )
    q, a = analyze.split_question_and_answers(txt)
    assert "0.0200 mol" in q
    assert "2630 K" not in q
    assert "A) T = 263 K" in a


def test_analyze_gas_problem_and_match_option():
    txt = (
        "En idealgas med stofmængden n = 0.0200 mol har trykket p = 1.35 atm "
        "og volumenet V = 3.20 L. Hvad er gassens temperatur?\n"
        "A) T = 1200 K\n"
        "B) T = 2630 K\n"
        "C) T = 500 K\n"
    )
    res = analyze.analyze_text(txt)
    assert "gas" in res["chosen_topics"]
    qs = {r["q"] for r in res["rows"]}
    assert {"n", "p", "V"}.issubset(qs)
    matched = [o["letter"] for o in res["options"] if o["matched"]]
    assert "B" in matched


def test_analyze_falling_charge_detects_topics_and_values():
    txt = (
        "En lille bold med massen m = 53 g har en elektrisk ladning q = 0.13 mC. "
        "Bolden starter fra hvile og falder højden h = 20 cm i tidsrummet t = 0.65 s "
        "i et konstant elektrisk felt.\n"
        "A) a = 0.47 m/s²\n"
        "B) a = 0.95 m/s²\n"
        "H) v = 0.62 m/s\n"
    )
    res = analyze.analyze_text(txt)
    assert "electric_field" in res["chosen_topics"] or "kinematics" in res["chosen_topics"]
    qs = {r["q"] for r in res["rows"]}
    assert {"m", "t"}.issubset(qs)
    assert any(q in qs for q in ("q", "Q_ch"))


def test_danish_kmt_and_braking_to_stop():
    txt = (
        "En bil kører med en fart af 220 km/t og kommer til standsning på 4.60 sekunder "
        "med konstant acceleration. Hvor langt kommer bilen?\n"
        "A) 70.8 m\n"
        "B) 103. m\n"
        "C) 141. m\n"
        "D) 195. m\n"
    )
    res = analyze.analyze_text(txt)
    assert "kinematics" in res["chosen_topics"]
    matched = [o["letter"] for o in res["options"] if o["matched"]]
    assert "C" in matched


def test_gravitation_doegn_and_scientific_km_options():
    txt = (
        "En planet har massen m = 5.97 · 10²⁴ kg og er i cirkulært kredsløb omkring en stjerne. "
        "Omløbstiden er 1039 døgn. Stjernen har massen M = 2.43 · 10²⁹ kg. "
        "Hvad er afstanden fra planeten til stjernen?\n"
        "A) 5.27 · 10⁶ km\n"
        "G) 126 · 10⁶ km\n"
        "H) 149 · 10⁶ km\n"
        "I) 188 · 10⁶ km\n"
    )
    res = analyze.analyze_text(txt)
    assert "gravitation" in res["chosen_topics"]
    matched = [o["letter"] for o in res["options"] if o["matched"]]
    assert "H" in matched


def _minimal_pdf_with_text(lines: list[str]) -> bytes:
    """Create a valid 1-page PDF with real selectable text lines."""
    stream_lines = ["BT", "/F1 12 Tf", "72 720 Td", "18 TL"]
    for i, ln in enumerate(lines):
        esc = ln.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream_lines.append(f"({esc}) Tj" if i == 0 else f"T* ({esc}) Tj")
    stream_lines.append("ET")
    stream = "\n".join(stream_lines).encode("latin-1")

    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n",
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
        b"5 0 obj << /Length " + str(len(stream)).encode() + b" >> stream\n" + stream + b"\nendstream endobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode())
    out.extend(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode())
    return bytes(out)


def test_analyze_endpoint_with_pdf_and_sub_boxes(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path))
    pdf_bytes = _minimal_pdf_with_text([
        "En idealgas med n = 0.0200 mol har p = 1.35 atm og V = 3.20 L.",
        "Hvad er temperaturen?",
        "A) T = 1200 K",
        "B) T = 2630 K",
    ])
    client = TestClient(app)
    r = client.post(
        "/api/examsets",
        content=pdf_bytes,
        headers={"Content-Type": "application/pdf", "X-Filename": "test_gas.pdf"},
    )
    assert r.status_code == 200
    set_id = r.json()["id"]

    r = client.post(f"/api/examsets/{set_id}/questions", json={"n": 1, "page": 1, "box": [0.05, 0.05, 0.95, 0.35]})
    assert r.status_code == 200

    # Auto split (no manual sub-boxes)
    r = client.post(f"/api/examsets/{set_id}/questions/1/analyze", json={})
    assert r.status_code == 200
    body = r.json()
    assert "gas" in body["chosen_topics"]
    assert any(row["q"] == "p" for row in body["rows"])
    assert any(o["letter"] == "B" and o["matched"] for o in body["options"])

    # Explicit question_box + answer_box inside the crop
    r2 = client.post(
        f"/api/examsets/{set_id}/questions/1/analyze",
        json={"question_box": [0.0, 0.0, 1.0, 0.35], "answer_box": [0.0, 0.25, 1.0, 0.70]},
    )
    assert r2.status_code == 200
    assert "0.0200 mol" in r2.json()["question_text"]
