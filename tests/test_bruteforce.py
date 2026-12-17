"""Unit and API tests for the dimension-guided formula brute-forcer."""

from __future__ import annotations

from fastapi.testclient import TestClient

from physix import bruteforce
from physix.app import app


def test_bruteforce_recovers_from_swapped_masses_and_converts_km():
    # Intentionally swapped: star mass in m, planet mass in M!
    rows = [
        {"q": "m", "value": "2.43e29 kg"},
        {"q": "M", "value": "5.97e24 kg"},
        {"q": "T_orb", "value": "1039 døgn"},
    ]
    options = [
        {"letter": "G", "text": "126 · 10^6 km", "value": "126e6 km"},
        {"letter": "H", "text": "149 · 10^6 km", "value": "149e6 km"},
        {"letter": "I", "text": "188 · 10^6 km", "value": "188e6 km"},
    ]
    res = bruteforce.bruteforce_matches(rows, options, topic_ids=["gravitation"])
    assert res["matches"], "Expected Kepler/orbit formula match"
    assert res["matches"][0]["letter"] == "H"
    assert res["matches"][0]["rel_error_pct"] < 1.0


def test_bruteforce_across_all_topics_without_topic_hint():
    rows = [
        {"q": "", "value": "220 km/t"},
        {"q": "", "value": "0 m/s"},
        {"q": "", "value": "4.60 s"},
    ]
    options = [
        {"letter": "A", "text": "70.8 m", "value": "70.8 m"},
        {"letter": "C", "text": "141 m", "value": "141 m"},
        {"letter": "D", "text": "195 m", "value": "195 m"},
    ]
    res = bruteforce.bruteforce_matches(rows, options, topic_ids=[], search_all_topics=True)
    assert any(m["letter"] == "C" for m in res["matches"])


def test_bruteforce_api_endpoint():
    client = TestClient(app)
    r = client.post(
        "/api/analyze/bruteforce",
        json={
            "rows": [
                {"q": "R", "value": "10 ohm"},
                {"q": "I", "value": "2.5 A"},
            ],
            "options": [
                {"letter": "A", "text": "12 V", "value": "12 V"},
                {"letter": "B", "text": "25 V", "value": "25 V"},
            ],
            "topics": ["current"],
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["matches"][0]["letter"] == "B"
    assert body["matches"][0]["formula_id"] == "ohms_law"
