"""Topics (overemner) with their formula sheets, loaded from content/topics/*.yaml."""

from __future__ import annotations

from functools import lru_cache

import yaml

from .core.units import dimensionality

from .examsets import data_root
from .paths import CONTENT_DIR

TOPICS_DIR = CONTENT_DIR / "topics"


@lru_cache(maxsize=1)
def load_topics() -> dict[str, dict]:
    topics = {}
    for f in TOPICS_DIR.glob("*.yaml"):
        topic = yaml.safe_load(f.read_text(encoding="utf-8"))
        for q in topic.get("quantities", []):  # lets the UI match a typed unit ("kW") to a quantity
            q["dim"] = dimensionality(q["unit"]) if q.get("unit") else None
        # exam exercises are copyrighted: they live in a local, git-ignored file next to the topic
        # (the desktop app does not bundle them: it reads them from the user's data folder, exercises/)
        local = TOPICS_DIR / "local" / f"{topic['id']}.exercises.yaml"
        if not local.exists():
            local = data_root() / "exercises" / f"{topic['id']}.exercises.yaml"
        if local.exists():
            topic["exercises"] = (yaml.safe_load(local.read_text(encoding="utf-8")) or {}).get("exercises", [])
        topics[topic["id"]] = topic
    return dict(sorted(topics.items(), key=lambda kv: kv[1].get("order", 99)))


def topic_summaries() -> list[dict]:
    return [
        {k: t.get(k) for k in ("id", "order", "title", "summary")}
        | {"n_formulas": len(t.get("formulas", [])), "groups": [g["title"] for g in t.get("groups", [])]}
        for t in load_topics().values()
    ]


def topic(topic_id: str) -> dict | None:
    return load_topics().get(topic_id)
