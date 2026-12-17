"""Dimension-guided formula brute-forcer for Physix.

Given the user's entered values (from Opgave-solver) and parsed multiple-choice options
(from Auto analyze), systematically searches all dimensionally valid formulas (1-step,
2-step chains, and simtools) across the chosen topics — or all 17 topics — converting units
automatically via pint, and ranks matches by topic relevance, number of inputs used,
symbol agreement, and numerical proximity. 100% deterministic and offline.
"""

from __future__ import annotations

import itertools
import math
from typing import Any

from . import analyze, calc
from .core.units import dimension_of, dimensionality, parse_quantity
from .topics import load_topics


def _dim_of_unit(unit: str) -> str:
    try:
        return dimensionality(unit) if unit else "[]"
    except Exception:
        return "[]"


def _parse_user_rows(rows: list[dict], all_t: dict[str, dict], page_topic_ids: list[str]) -> list[dict]:
    """Attach physical dimension and normalized raw value to each non-empty user row."""
    # Look up default units from page topics first, then all topics
    q_unit: dict[str, str] = {}
    for tid in page_topic_ids + [k for k in all_t if k not in page_topic_ids]:
        t = all_t.get(tid)
        if not t:
            continue
        for q in t.get("quantities", []):
            q_unit.setdefault(q["id"], q.get("unit", ""))

    parsed: list[dict] = []
    seen_vals: set[tuple[str, str]] = set()
    for idx, r in enumerate(rows):
        raw = (r.get("value") or "").strip()
        if not raw:
            continue
        qid = (r.get("q") or "").strip()
        dim, has_num = dimension_of(raw)
        unit_fallback = q_unit.get(qid, "")
        if dim is None:
            if unit_fallback:
                dim = _dim_of_unit(unit_fallback)
                raw = f"{raw} {unit_fallback}".strip()
            else:
                dim = "[]"
        key = (dim, raw)
        # Keep distinct rows if they have different q ids or values, avoid exact duplicate alias explosions
        if key in seen_vals:
            continue
        seen_vals.add(key)
        parsed.append({"idx": idx, "q": qid, "raw": raw, "dim": dim})
    return parsed


def _parse_target_options(options: list[dict]) -> list[dict]:
    """Extract numeric answer options with their physical dimension."""
    out: list[dict] = []
    for opt in options:
        val = (opt.get("value") or "").strip()
        if not val:
            continue
        dim, _ = dimension_of(val)
        if dim is None:
            # Dimensionless option (e.g. "0.45", "2.5", "3.2 %")
            dim = "[]"
        out.append({
            "letter": opt.get("letter", "?"),
            "text": opt.get("text", val),
            "value": val,
            "dim": dim,
        })
    return out


def _assignments(need_vars: list[dict], pool: list[dict], max_perms: int = 6) -> list[list[tuple[dict, dict]]]:
    """Generate up to max_perms valid 1-to-1 assignments of pool items to need_vars by dimension."""
    choices: list[list[dict]] = []
    for v in need_vars:
        v_dim = _dim_of_unit(v.get("unit", ""))
        cands = [item for item in pool if item["dim"] == v_dim]
        if not cands:
            return []
        # Prefer exact q-id match first so the best assignment is always tried within max_perms
        vq = v.get("q", "")
        cands.sort(key=lambda it: (0 if it["q"] == vq else 1, it["idx"]))
        choices.append(cands[:4])

    valid: list[list[tuple[dict, dict]]] = []
    for combo in itertools.product(*choices):
        idxs = [it["idx"] for it in combo]
        if len(set(idxs)) != len(idxs):
            continue  # 1-to-1: don't assign the same user row to two variables in one formula
        valid.append(list(zip(need_vars, combo)))
        if len(valid) >= max_perms:
            break
    return valid


def _match_value_to_options(
    val_si: float,
    unit: str,
    target_opts: list[dict],
    tol: float,
) -> list[tuple[dict, float]]:
    """Return all target options whose value matches val_si (in unit) within relative tolerance tol."""
    u_dim = _dim_of_unit(unit)
    hits: list[tuple[dict, float]] = []
    for opt in target_opts:
        if opt["dim"] != u_dim:
            continue
        try:
            o_mag = parse_quantity(opt["value"], unit)
        except Exception:
            continue
        denom = max(abs(val_si), 1e-12)
        rel = min(abs(o_mag - val_si) / denom, abs(abs(o_mag) - abs(val_si)) / denom)
        if rel <= tol:
            hits.append((opt, rel))
    return hits


def bruteforce_matches(
    rows: list[dict],
    options: list[dict],
    topic_ids: list[str] | None = None,
    search_all_topics: bool = False,
    tol: float = 0.025,
    max_results: int = 6,
) -> dict[str, Any]:
    """Search dimensionally valid formulas (1-step + 2-step) matching any parsed answer option."""
    all_t = load_topics()
    page_ids = [tid for tid in (topic_ids or []) if tid in all_t]
    target_opts = _parse_target_options(options)
    if not target_opts:
        return {"matches": [], "checked_formulas": 0, "note": "Ingen tal-svarmuligheder fundet at matche imod."}

    user_pool = _parse_user_rows(rows, all_t, page_ids)
    if not user_pool:
        return {"matches": [], "checked_formulas": 0, "note": "Indsæt mindst én værdi i Opgave-solveren først."}

    # Also include 1-step derived values from page topics (2-step chaining!)
    chain_pool = list(user_pool)
    next_idx = len(user_pool)
    if page_ids:
        page_topics = [all_t[tid] for tid in page_ids]
        known_map = {r["q"]: r["raw"] for r in user_pool if r["q"]}
        if known_map:
            try:
                exp = calc.explore_many(page_topics, known_map)
                q_units = {q["id"]: q.get("unit", "") for t in page_topics for q in t.get("quantities", [])}
                for d in exp.get("derived", []):
                    u = q_units.get(d["q"], "")
                    dim = _dim_of_unit(u)
                    disp = d.get("display", "")
                    if disp and all(item["q"] != d["q"] for item in chain_pool):
                        chain_pool.append({
                            "idx": next_idx,
                            "q": d["q"],
                            "raw": disp,
                            "dim": dim,
                            "via": d.get("formula"),
                        })
                        next_idx += 1
            except Exception:
                pass

    target_dims = {o["dim"] for o in target_opts}
    search_ids = list(all_t.keys()) if (search_all_topics or not page_ids) else page_ids
    # Always put page topics first
    search_ids = page_ids + [tid for tid in search_ids if tid not in page_ids]

    checked = 0
    raw_matches: list[dict] = []

    for tid in search_ids:
        t = all_t[tid]
        in_page = tid in page_ids
        consts = {q["id"]: str(q["const"]) for q in t.get("quantities", []) if q.get("const")}

        for f in t.get("formulas", []):
            spec = f.get("calc")
            if not spec:
                continue
            vars_ = spec.get("vars", [])
            if len(vars_) < 2:
                continue

            for u in vars_:
                u_unit = u.get("unit", "")
                u_dim = _dim_of_unit(u_unit)
                if u_dim not in target_dims:
                    continue

                others = [v for v in vars_ if v is not u]
                const_vals: dict[str, str] = {}
                need_vars: list[dict] = []
                for v in others:
                    vq = v.get("q", "")
                    if vq in consts:
                        const_vals[v["name"]] = consts[vq]
                    else:
                        need_vars.append(v)

                if not need_vars:
                    continue

                assigns = _assignments(need_vars, chain_pool, max_perms=6)
                for pairs in assigns:
                    checked += 1
                    val_dict = dict(const_vals)
                    for v, item in pairs:
                        val_dict[v["name"]] = item["raw"]
                    try:
                        res = calc.solve(f, u["name"], val_dict)
                    except Exception:
                        continue
                    if not math.isfinite(res["value"]):
                        continue

                    hits = _match_value_to_options(res["value"], u_unit, target_opts, tol)
                    for opt, rel in hits:
                        sym_hits = sum(1 for v, item in pairs if v.get("q") and v.get("q") == item["q"])
                        uses_derived = any(item.get("via") for _, item in pairs)
                        raw_matches.append({
                            "letter": opt["letter"],
                            "option_text": opt["text"],
                            "formula_id": f["id"],
                            "formula": f["name"],
                            "topic_id": tid,
                            "topic_title": t["title"],
                            "in_page_topic": in_page,
                            "unknown_sym": u.get("sym", u["name"]),
                            "unknown_label": u.get("label", u["name"]),
                            "computed_display": res["display"],
                            "rel_error_pct": round(rel * 100.0, 2),
                            "used_count": len(pairs),
                            "sym_hits": sym_hits,
                            "uses_derived": uses_derived,
                            "assignment": [
                                {"sym": v.get("sym", v["name"]), "label": v.get("label", v["name"]), "value": item["raw"], "via": item.get("via")}
                                for v, item in pairs
                            ],
                            "steps": res["steps"],
                        })

    # Rank: page topic first, more user inputs used, direct > chained, exact symbol match, lowest error
    raw_matches.sort(
        key=lambda m: (
            0 if m["in_page_topic"] else 1,
            -m["used_count"],
            1 if m["uses_derived"] else 0,
            -m["sym_hits"],
            m["rel_error_pct"],
        )
    )

    # Deduplicate by (letter, formula_id)
    deduped: list[dict] = []
    seen: set[tuple[str, str]] = set()
    for m in raw_matches:
        key = (m["letter"], m["formula_id"])
        if key in seen:
            continue
        seen.add(key)
        deduped.append(m)
        if len(deduped) >= max_results:
            break

    return {
        "matches": deduped,
        "checked_formulas": checked,
        "note": None if deduped else "Ingen formel gav et resultat tæt på svarmulighederne. Prøv 'Søg i alle emner' eller tjek enhederne.",
    }
