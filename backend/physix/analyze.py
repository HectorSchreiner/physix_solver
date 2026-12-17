"""Deterministic, offline auto-analyzer for exam questions.

Extracts text from a PDF cut-out (via PDFium's text layer, with optional local Tesseract OCR
fallback for scanned pages/screenshots), strips duplicate bilingual translations, splits question
text from answer options (either from user-marked regions or automatically at 'A) ...'), ranks
matching topics, recommends a visual simulator when appropriate, extracts physical quantities for
the task solver, and checks whether derived results match any answer option.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import unicodedata
from pathlib import Path

from . import calc, examsets, simtools
from .core.units import dimension_of, parse_quantity, parse_quantity_with_uncertainty
from .topics import load_topics, topic as get_topic

# Curated Danish + English physics keywords per topic id (all deterministic, no generative AI).
TOPIC_KEYWORDS: dict[str, list[str]] = {
    "heat": [
        "varme", "temperatur", "celsius", "kelvin", "smelte", "koge", "fryse", "fryser", "køleskab",
        "kalorimetri", "varmekapacitet", "varmeledning", "varmestråling", "kogeplade", "gryde",
        "længdeudvidelse", "volumenudvidelse", "faseovergang", "ledningsevne", "heat", "temperature",
        "melting", "boiling", "freezer", "refrigerator", "conduction", "radiation", "specific heat",
        "cop", "k_r", "latent",
    ],
    "gas": [
        "idealgas", "ideal gas", "mol", "molekyle", "molecule", "rms", "middelfart", "boltzmann",
        "beholder", "container", "gaskonstant", "van der waals", "tryk", "pressure", "atm", "bar",
        "frihedsgrader", "degrees of freedom", "avogadro",
    ],
    "first_law": [
        "isobar", "isokor", "isoterm", "adiabat", "indre energi", "internal energy", "pv-diagram",
        "kredsproces", "cycle", "udvide", "expand", "komprimer", "compress",
        "hovedsætning", "first law", "c_v", "c_p", "gamma",
    ],
    "second_law": [
        "entropi", "entropy", "carnot", "varmepumpe", "heat pump", "varmemaskine", "heat engine",
        "virkningsgrad", "effektivitet", "efficiency", "reservoir", "køleskab", "refrigerator",
        "ydelsesfaktor", "cop", "q_h", "q_c", "2. hovedsætning", "second law",
    ],
    "gravitation": [
        "gravitation", "tyngdelov", "planet", "satellit", "satellite", "omløbstid", "orbit",
        "ellipse", "kepler", "undvigelsesfart", "escape", "måne", "moon", "solen", "jorden",
        "earth",
    ],
    "electric_field": [
        "ladning", "charge", "elektrisk felt", "electric field", "coulomb", "punktladning",
        "point charge", "dipol", "dipole", "elektron", "electron", "proton", "v/m", "n/c",
        "mc", "µc", "uc", "nc",
    ],
    "potential": [
        "potential", "spænding", "voltage", "volt", "elektronvolt", "kondensator",
        "capacitor", "kapacitans", "farad", "ækvipotential", "equipotential", "feltlinje",
    ],
    "current": [
        "strøm", "current", "modstand", "resistance", "resistivitet", "resistivity", "ohm",
        "ledning", "wire", "conductor", "tværsnit", "cross-section", "drifthastighed", "drift",
        "emf", "emk", "klemspænding", "terminal voltage", "batteri", "battery", "ampere",
    ],
    "magnetic_force": [
        "magnetfelt", "magnetic field", "lorentz", "tesla", "cyklotron", "ladet partikel",
        "charged particle", "cirkelbane", "højrehåndsregel", "strømførende", "hall",
    ],
    "magnetic_sources": [
        "lang lige leder", "lange lige ledninger", "long straight wire", "spole", "solenoide",
        "solenoid", "ampere", "biot", "savart", "strømsløjfe", "parallelle ledere",
    ],
    "induction": [
        "induktion", "induction", "induceret", "induced", "faraday", "lenz", "magnetisk flux",
        "magnetic flux", "weber", "sløjfe", "loop", "kvadratisk leder", "selvinduktion", "henry",
        "magnetfeltstyrken", "øges med tiden",
    ],
    "kinematics": [
        "acceleration", "slutfart", "startfart", "hastighed", "velocity", "speed", "kast",
        "thrown", "projectile", "frit fald", "free fall", "falder", "falls", "fra hvile",
        "from rest", "tidsrummet", "højden", "height", "indhenter", "mødes", "bremser",
        "cirkelbevægelse", "centripetal", "omdrejninger",
    ],
    "forces": [
        "friktion", "friction", "skråplan", "inclined plane", "normalkraft", "normal force",
        "snorkraft", "tension", "newton", "klods", "box", "kasse", "ru overflade", "rough",
        "glat", "smooth", "trækkes", "pulled", "luftmodstand", "air resistance",
        "kraft", "force", "maksimale kraft", "leverer",
    ],
    "energy": [
        "arbejde", "work", "kinetisk energi", "kinetic energy", "potentiel energi",
        "potential energy", "fjeder", "spring", "hooke", "effekt", "power", "watt", "joule",
        "energibevarelse", "conservation of energy", "varmeudvikling",
    ],
    "momentum": [
        "stød", "collision", "impuls", "momentum", "elastisk", "elastic", "uelastisk",
        "inelastic", "kraftstød", "impulse", "hænger sammen", "stick", "støder sammen",
        "massemidtpunkt", "center of mass",
    ],
    "rotation": [
        "rotation", "roterer", "rotates", "inertimoment", "moment of inertia", "kraftmoment",
        "torque", "vinkelhastighed", "angular", "trisse", "pulley", "skive", "disc", "disk",
        "stang", "rod", "drejepunkt", "pivot", "impulsmoment", "angular momentum", "steiner",
        "ruller", "rolling", "rad/s",
    ],
    "uncertainty": [
        "usikkerhed", "uncertainty", "spredning", "standardafvigelse", "middelværdi", "mean",
        "standardscore", "måleserie", "relativ usikkerhed", "fejlforplantning", "dimensionsanalyse",
        "eksperiment", "målinger", "measurements", "instrument", "np.array",
    ],
}

# Simulator recommendations: (sim_id, title, topic_id, trigger_keywords)
SIM_HINTS: list[tuple[str, str, str, list[str]]] = [
    ("kredsproces", "Kredsprocesbygger", "first_law", ["pv-diagram", "kredsproces", "isobar", "isoterm", "adiabat"]),
    ("maskiner", "Maskinediagram", "second_law", ["varmepumpe", "heat pump", "varmemaskine", "heat engine", "carnot"]),
    ("varmekurve", "Varmekurve", "heat", ["faseovergang", "fryser", "smeltevarme", "solid form", "liquid form"]),
    ("kast", "Kast-løser", "electric_field", ["falder", "elektrisk felt", "kast", "thrown", "projectile", "bolden falder"]),
    ("ladninger", "Ladningsbræt", "electric_field", ["punktladning", "point charge", "ligesidede trekant"]),
    ("ledere", "Lederbræt", "magnetic_sources", ["lange lige ledninger", "lang lige leder", "long straight wire"]),
    ("feltomraader", "Feltområder og partikelbane", "magnetic_force", ["ladet partikel", "charged particle", "magnetfelt"]),
    ("bt-graf", "B(t) → induceret strøm", "induction", ["kvadratisk leder", "induceret strøm", "b(t)", "magnetfeltstyrken"]),
    ("skraaplan", "Skråplan og friktion", "forces", ["skråplan", "inclined plane", "ru overflade", "ovenpå hinanden"]),
    ("bevaegelse", "Bevægelsesgrafer og mødepunkt", "kinematics", ["derefter har legemet", "indhenter", "mødes", "hastighedsgraf"]),
    ("stoed", "Stød", "momentum", ["støder sammen", "collide", "elastisk", "uelastisk"]),
    ("kraftmoment", "Kraftmoment og impulsmoment", "rotation", ["kraftmoment", "torque", "roterende skive", "drejepunkt"]),
    ("trisse", "Trisse og lod", "rotation", ["trisse", "pulley"]),
    ("regression", "Lineær regression og linearisering", "uncertainty", ["np.array", "svingningstiden", "målinger med forskellige"]),
    ("maaleserie", "Måleserie", "uncertainty", ["gentagne gange", "måleserie", "standardscore"]),
]

# Known physical unit tokens (longest first for regex alternation).
UNIT_TOKENS = [
    "kJ/(kg*K)", "J/(kg*K)", "kJ/(kg·K)", "J/(kg·K)", "J/(kgK)", "kJ/(kgK)",
    "W/(m*K)", "W/(m·K)", "W/(mK)",
    "km/h", "km/t", "m/s^2", "m/s²", "m/s2", "m/s", "cm/s", "rad/s^2", "rad/s²", "rad/s",
    "kg*m^2", "kg·m²", "kg m^2", "kg/m^3", "kg/m³", "g/cm^3", "g/cm³",
    "kJ/kg", "J/kg", "V/m", "kV/m", "N/C", "N/m", "N·m", "N*m",
    "Pa", "kPa", "MPa", "atm", "bar",
    "°C", "degC", "K", "kW", "MW", "mW", "W", "kJ", "MJ", "mJ", "J", "eV", "keV", "MeV",
    "km", "cm", "mm", "µm", "um", "nm", "m",
    "kg", "mg", "µg", "ug", "g", "tons", "ton",
    "mL", "ml", "dL", "L",
    "sekunder", "sekund", "sek", "minutter", "minut", "timer", "døgn", "dage", "dag", "days", "day", "år", "years", "year", "ms", "µs", "us", "ns", "min", "h", "s",
    "mC", "µC", "uC", "nC", "pC", "C",
    "mA", "µA", "uA", "kA", "A",
    "kV", "mV", "V",
    "kΩ", "MΩ", "mΩ", "Ω", "ohm",
    "mT", "µT", "uT", "T",
    "kHz", "MHz", "Hz",
    "kN", "MN", "mN", "N",
    "mmol", "mol", "°", "deg", "rad", "%",
]

_UNIT_RE = "(?:" + "|".join(re.escape(u) for u in UNIT_TOKENS) + ")"
# Supports "15.", "4190.", "1,35", "2.0e-3", "1.5 × 10^5", and optional "± 0.05" / "+- 0.05"
_PLAIN_NUM = r"[+-]?\d+(?:[.,]\d*)?(?:\s*(?:[×x·]\s*10\s*\^?\s*[+-]?\d+|e[+-]?\d+))?"
_NUM_RE = rf"{_PLAIN_NUM}(?:\s*(?:±|\+/-|\+-)\s*{_PLAIN_NUM})?"

# Explicit assignment: "m = 53 g", "v_0 = 20.0 m/s", "K_R = 2.50"
_ASSIGN_RE = re.compile(
    rf"(?<![A-Za-z0-9_])([A-Za-zΔΩμµρ][A-Za-z0-9_₀-₉]{{0,5}})\s*=\s*({_NUM_RE})(?:\s*({_UNIT_RE})(?![A-Za-zΩµμ°⁻^\-]))?"
)
# Standalone number + unit: "20 cm", "0.65 s", "2.3 L", "15. °C"
_NUM_UNIT_RE = re.compile(rf"(?<![A-Za-z0-9_.,])({_NUM_RE})\s*({_UNIT_RE})(?![A-Za-zΩµμ°⁻^\-])")
# Multiple choice start: "A) ..." or "A. ..."
_MC_START_RE = re.compile(r"(?m)^\s*A\s*[\)\.]\s+")
_MC_OPT_RE = re.compile(r"(?m)^\s*([A-J])\s*[\)\.]\s*(.+?)(?=\n\s*[A-J]\s*[\)\.]\s*|\Z)", re.DOTALL)

# Context words hinting at specific quantity ids when no explicit symbol is given.
_CONTEXT_HINTS: list[tuple[str, list[str]]] = [
    ("T_start", ["starttemperatur", "starter fra", "initial temperature", "begynder ved"]),
    ("T_end", ["sluttemperatur", "koger", "final temperature", "varmes til", "afkøles til"]),
    ("T1", ["starttemperatur", "starter fra", "initial temperature", "begynder ved", "vandet er", "fra"]),
    ("T2", ["sluttemperatur", "koger", "final temperature", "varmes til", "afkøles til", "kogepladen er"]),
    ("T_h", ["kogepladen er", "varm side", "varme reservoir"]),
    ("T_c", ["vandet er", "kold side", "kolde reservoir"]),
    ("v0", ["startfart", "starthastighed", "initial speed", "initial velocity", "med en fart", "fart af", "kører med"]),
    ("v", ["slutfart", "hastighed", "fart", "speed", "velocity"]),
    ("P_el", ["elektrisk effekt", "kompressor", "køleskab", "fryser", "varmepumpe"]),
    ("P", ["effekt", "varmestrøm", "leverer", "gasblus", "power"]),
    ("K_R", ["cop", "ydelsesfaktor", "k_r"]),
    ("c", ["varmekapacitet", "specific heat"]),
    ("k", ["ledningsevne", "conductivity"]),
    ("L_f", ["smeltevarme", "latent"]),
    ("h_fall", ["falder højden", "faldhøjde"]),
    ("h", ["højde", "højden", "height", "over jorden"]),
    ("d", ["diameter"]),
    ("L", ["tykkelse", "thickness", "længde", "length", "sidelængde"]),
    ("r", ["radius"]),
    ("m", ["masse", "massen", "mass", "vejer", "weighing"]),
    ("V", ["volumen", "rumfang", "volume", "vand"]),
    ("t", ["tid", "tidsrum", "time", "tager"]),
    ("Q_ch", ["ladning", "charge"]),
    ("q", ["ladning", "charge"]),
    ("E", ["elektrisk felt", "electric field"]),
    ("B", ["magnetfelt", "magnetic field"]),
    ("I", ["strøm", "current"]),
    ("R", ["modstand", "resistance"]),
]

# Symbol aliases (lowercase normalized) -> candidate quantity ids
_SYM_ALIASES: dict[str, list[str]] = {
    "m": ["m", "m1", "M"],
    "q": ["Q_ch", "q", "Q"],
    "h": ["dx", "h_fall", "h", "y0", "dy", "L"],
    "t": ["t", "t_fall", "dt", "T_per"],
    "p": ["p", "P_el", "P", "p1"],
    "v": ["v", "V", "V1", "v1"],
    "v0": ["v0", "v_0", "v1"],
    "v1": ["v1", "v0"],
    "v2": ["v2", "v"],
    "a": ["a", "L", "A"],
    "f": ["F", "f"],
    "e": ["E", "E_kin", "E_el"],
    "b": ["B"],
    "i": ["I"],
    "r": ["R", "r"],
    "l": ["L", "l", "d"],
    "l_f": ["L_f", "L_lat"],
    "lf": ["L_f", "L_lat"],
    "d": ["d", "L"],
    "n": ["n", "N"],
    "k": ["k", "K_R", "K_P"],
    "k_r": ["K_R"],
    "cop": ["K_R", "K_P"],
    "k_p": ["K_P"],
    "t1": ["T1", "T_c"],
    "t2": ["T2", "T_h"],
    "dt": ["dT", "dt"],
    "rho": ["rho", "rho_el"],
    "c": ["c", "C"],
    "theta": ["theta"],
    "omega": ["omega", "omega0"],
    "w": ["W"],
}


_SUP_TRANS = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺", "0123456789-+")


def normalize_pdf_text(raw: str) -> str:
    """Clean PDFium/Word math-font artifacts (e.g., '𝑝𝑝 = 1.0 atm', '15. C', 'm/s²', '(1.7 ± 0.1)·10³')."""
    if not raw:
        return ""
    # Convert Unicode superscript exponents (10²⁴, 10⁻³, 10⁶, m/s², m³, s⁻¹) BEFORE NFKC merges them into plain digits!
    text = re.sub(r"10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)", lambda m: "10^" + m.group(1).translate(_SUP_TRANS), raw)
    text = re.sub(r"([A-Za-z])([²³⁴]|⁻[¹²³])", lambda m: m.group(1) + "^" + m.group(2).translate(_SUP_TRANS), text)
    text = unicodedata.normalize("NFKC", text)
    # Expand parenthesized scientific uncertainty: '(1.7 ± 0.1) · 10^3' -> '1.7e3 ± 0.1e3'
    text = re.sub(
        r"\(\s*([+-]?\d+(?:[.,]\d*)?)\s*(?:±|\+/-|\+-)\s*([+-]?\d+(?:[.,]\d*)?)\s*\)\s*[·⋅×*x]\s*10\s*\^?\s*([+-]?\d+)",
        r"\1e\3 ± \2e\3",
        text,
    )
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\u00a0", " ").replace("−", "-").replace("–", "-")
    text = text.replace("∙", "·").replace("⋅", "·")
    # Symbol-font degree glyph (\uf0b0) and masculine ordinal -> °
    text = text.replace("\uf0b0", "°").replace("º", "°")
    # Ohm sign -> Greek Omega
    text = text.replace("\u2126", "Ω")
    # Join broken PDF fraction units across newlines
    text = re.sub(r"kJ\s*\n\s*kg\s*[·*]\s*K", "kJ/(kg*K)", text)
    text = re.sub(r"J\s*\n\s*kg\s*[·*]\s*K", "J/(kg*K)", text)
    text = re.sub(r"\bkJkg\b", "kJ/kg", text)
    text = re.sub(r"\bJkg\b", "J/kg", text)
    text = text.replace("J/(kgK)", "J/(kg*K)").replace("kJ/(kgK)", "kJ/(kg*K)").replace("W/(mK)", "W/(m*K)")
    # Word-exported DTU exam PDFs duplicate italic variable letters right before '=' or a subscript:
    # e.g. 'pp = 1.0 atm', 'TT = 10 °C', 'mm = 53 g', 'qq = 0.13 mC', 'LLff = 334 kJ/kg'
    text = re.sub(r"(?<![A-Za-z])([A-Za-z])\1([A-Za-z])\2(?=\s*=)", r"\1_\2", text)
    text = re.sub(r"(?<![A-Za-z])([A-Za-z])\1(?=\s*=)", r"\1", text)
    text = re.sub(r"(?<![A-Za-z])([A-Za-z])\1(?=[0-9₀-₉]\s*=)", r"\1", text)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.split("\n")]
    return "\n".join(ln for ln in lines if ln)


def strip_bilingual_duplicate(question_text: str) -> str:
    """If a question contains both a Danish version and an English translation, keep only Danish.

    DTU 10060 exams print the Danish text followed by the English translation, which otherwise
    causes every given value to appear twice and get assigned to two different quantities.
    """
    lines = question_text.splitlines()
    da_markers = (" og ", " er ", " med ", " en ", " et ", " fra ", " til ", " som ", " har ", " ved ", " hvad ", " hvilke")
    en_markers = (" the ", " and ", " is ", " with ", " from ", " has ", " what ", " which ", " are ", " for ", " in a ")

    seen_da = False
    kept: list[str] = []
    for ln in lines:
        low = f" {ln.lower()} "
        da_hits = sum(1 for m in da_markers if m in low)
        en_hits = sum(1 for m in en_markers if m in low)
        if da_hits >= 2 or any(ch in low for ch in "æøå"):
            seen_da = True
            kept.append(ln)
        elif seen_da and en_hits >= 2 and da_hits == 0:
            # English translation line following Danish text -> skip
            continue
        else:
            kept.append(ln)
    return "\n".join(kept).strip() or question_text


def _sub_box_on_page(qbox: tuple[float, float, float, float], sub: tuple[float, float, float, float] | None) -> tuple[float, float, float, float]:
    if sub is None:
        return qbox
    ql, qt, qr, qb = qbox
    sl, st, sr, sb = sub
    return (
        ql + sl * (qr - ql),
        qt + st * (qb - qt),
        ql + sr * (qr - ql),
        qt + sb * (qb - qt),
    )


def extract_pdf_text(pdf_path: Path, page_1based: int, box: tuple[float, float, float, float]) -> str:
    """Extract text inside a normalized (l, t, r, b) box on a 1-based PDF page via PDFium."""
    import pypdfium2 as pdfium

    if not pdf_path.is_file():
        return ""
    l, t, r, b = box
    with examsets._PDFIUM:
        doc = pdfium.PdfDocument(str(pdf_path))
        try:
            if not 1 <= page_1based <= len(doc):
                return ""
            page = doc[page_1based - 1]
            pw, ph = page.get_size()
            tp = page.get_textpage()
            try:
                raw = tp.get_text_bounded(
                    left=max(0.0, l * pw - 2.0),
                    bottom=max(0.0, (1.0 - b) * ph - 2.0),
                    right=min(pw, r * pw + 2.0),
                    top=min(ph, (1.0 - t) * ph + 2.0),
                )
            finally:
                tp.close()
        finally:
            doc.close()
    return normalize_pdf_text(raw)


def ocr_image_fallback(img_path: Path, sub_box: tuple[float, float, float, float] | None = None) -> tuple[str, str | None]:
    """Run local Tesseract OCR if installed; returns (text, warning)."""
    tess = shutil.which("tesseract")
    if not tess:
        return "", "PDF'en har intet tekstlag i dette udsnit, og lokal OCR (tesseract) er ikke installeret."
    if not img_path.is_file():
        return "", "Kunne ikke finde opgavebilledet til OCR."
    from PIL import Image
    import tempfile

    with Image.open(img_path) as img:
        if sub_box is not None:
            w, h = img.size
            l, t, r, b = sub_box
            img = img.crop((round(l * w), round(t * h), round(r * w), round(b * h)))
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp_path = Path(tmp.name)
            img.save(tmp_path, format="PNG")
    try:
        for lang in ("dan+eng", "eng"):
            res = subprocess.run([tess, str(tmp_path), "stdout", "-l", lang], capture_output=True, text=True, timeout=15)
            if res.returncode == 0 and res.stdout.strip():
                return normalize_pdf_text(res.stdout), None
        return "", "OCR fandt ingen læsbar tekst i udsnittet."
    except Exception:
        return "", "Lokal OCR fejlede under læsning af billedet."
    finally:
        tmp_path.unlink(missing_ok=True)


def split_question_and_answers(text: str) -> tuple[str, str]:
    """Split raw question text into (question_part, answer_options_part) at 'A) ...'."""
    m = _MC_START_RE.search(text)
    if not m:
        return text.strip(), ""
    return text[: m.start()].strip(), text[m.start() :].strip()


def classify_topics(question_text: str, topics_list: list[dict] | None = None) -> list[dict]:
    """Deterministically rank topics for a question text. Returns top matches with scores."""
    topics_list = topics_list if topics_list is not None else list(load_topics().values())
    low = question_text.lower()
    scores: list[tuple[float, dict]] = []

    for t in topics_list:
        tid = t["id"]
        score = 0.0
        for kw in TOPIC_KEYWORDS.get(tid, []):
            k = kw.lower()
            if len(k) <= 3:
                if re.search(rf"(?<![a-zæøå]){re.escape(k)}(?![a-zæøå])", low):
                    score += 2.0
            elif k in low:
                score += 3.0 if " " in k else 2.2

        for f in t.get("formulas", []):
            name = (f.get("name") or "").lower()
            if len(name) >= 5 and name in low:
                score += 1.5

        if score > 0:
            scores.append((score, t))

    scores.sort(key=lambda x: -x[0])
    if not scores:
        return []
    top_score = scores[0][0]
    picked = []
    for sc, t in scores[:3]:
        if len(picked) == 0 or sc >= 0.45 * top_score:
            picked.append({"id": t["id"], "title": t["title"], "score": round(sc, 2)})
        if len(picked) >= 2:
            break
    return picked


def recommend_sim(question_text: str) -> dict | None:
    """Suggest a Physix visual simulator when the question matches a classic simulator archetype."""
    low = question_text.lower()
    best: tuple[int, dict] | None = None
    for sim_id, title, topic_id, kws in SIM_HINTS:
        hits = sum(1 for kw in kws if kw in low)
        if hits > 0 and (best is None or hits > best[0]):
            best = (hits, {"id": sim_id, "title": title, "topic": topic_id})
    return best[1] if best else None


def _norm_sym(sym: str) -> str:
    s = unicodedata.normalize("NFKC", sym)
    s = s.replace("\\", "").replace("{", "").replace("}", "").replace(" ", "")
    s = s.replace("Δ", "d").replace("∆", "d")
    return s.lower()


def _clean_num_value(num_str: str, unit_str: str | None) -> str:
    pm = re.split(r"\s*(?:±|\+/-|\+-)\s*", num_str.strip(), maxsplit=1)
    def clean_one(s: str) -> str:
        n = re.sub(r"\s*[×x·]\s*10\s*\^?\s*", "e", s.strip())
        n = n.replace(",", ".").replace(" ", "")
        return n[:-1] if n.endswith(".") else n

    u = (unit_str or "").strip()
    if len(pm) == 2:
        n1, n2 = clean_one(pm[0]), clean_one(pm[1])
        return f"{n1} ± {n2} {u}".strip()
    n = clean_one(pm[0])
    if u == "°C":
        return f"{n} °C"
    return f"{n} {u}".strip()


def _match_quantity(
    sym: str | None,
    raw_val: str,
    context: str,
    full_low: str,
    quantities: list[dict],
    used_qs: set[str],
) -> dict | None:
    dim, _ = dimension_of(raw_val)
    ctx_low = context.lower()

    def dim_ok(q: dict) -> bool:
        qdim = q.get("dim")
        if dim is None or qdim is None:
            return True
        return dim == qdim

    # Special domain rule: refrigerator/freezer/heat-pump power is electric power P_el, not heat flow P
    if any(w in full_low for w in ("køleskab", "fryser", "varmepumpe", "cop", "k_r")):
        p_el = next((x for x in quantities if x["id"] == "P_el" and x["id"] not in used_qs and dim_ok(x)), None)
        if p_el and dim is not None and p_el.get("dim") == dim:
            return p_el

    # 1. Explicit symbol match (exact case first so 'M' != 'm', 'T' != 't', 'V' != 'v')
    if sym:
        sym_clean = unicodedata.normalize("NFKC", sym).strip()
        for q in quantities:
            if not dim_ok(q) or q["id"] in used_qs:
                continue
            qsym_exact = q.get("sym", "").replace("\\", "").replace("{", "").replace("}", "").strip()
            if q["id"] == sym_clean or qsym_exact == sym_clean:
                return q
        ns = _norm_sym(sym)
        alias_ids = _SYM_ALIASES.get(ns, [])
        candidates = []
        for q in quantities:
            if not dim_ok(q):
                continue
            qsym = _norm_sym(q.get("sym", ""))
            qid = q["id"].lower()
            if q["id"] in alias_ids or qid == ns or qsym == ns:
                candidates.append(q)
        for q in candidates:
            if q["id"] not in used_qs:
                return q
        # Second occurrence of V -> V_end, T -> T_end, p -> p_end
        pair_map = {
            "v": ("V_start", "V_end"),
            "t": ("T_start", "T_end", "T_c", "T_h", "T"),
            "p": ("p_start", "p_end"),
        }
        for tid in pair_map.get(ns, ()):
            q = next((x for x in quantities if x["id"] == tid and x["id"] not in used_qs and dim_ok(x)), None)
            if q:
                return q

    # 2. Context-word match with compatible dimension
    if dim is not None:
        for qid, words in _CONTEXT_HINTS:
            if any(w in ctx_low for w in words):
                q = next((x for x in quantities if x["id"] == qid and x["id"] not in used_qs and dim_ok(x)), None)
                if q:
                    return q

        # 3. Matching physical dimension (skip material constants unless explicit symbol or context matched)
        dim_matches = [
            q for q in quantities
            if q.get("dim") == dim and not q.get("const") and not q.get("material") and q["id"] not in used_qs
        ]
        if len(dim_matches) == 1:
            return dim_matches[0]
        for pref in ("m", "t", "h_fall", "h", "L", "d", "V", "p", "T1", "T2", "T_h", "T_c", "T", "P", "P_el", "Q_ch", "q", "v0", "v", "a", "F", "R", "I"):
            q = next((x for x in dim_matches if x["id"] == pref), None)
            if q:
                return q

    return None


def extract_values(question_text: str, selected_topics: list[dict]) -> tuple[list[dict], list[str]]:
    """Extract solver rows [{q, value}] from question text for the selected topics."""
    clean_q = strip_bilingual_duplicate(question_text)
    full_low = clean_q.lower()

    quantities: list[dict] = []
    seen_q: set[str] = set()
    for t in selected_topics:
        for q in t.get("quantities", []):
            if q["id"] not in seen_q:
                seen_q.add(q["id"])
                quantities.append(q)

    rows: list[dict] = []
    used_qs: set[str] = set()
    covered_spans: list[tuple[int, int]] = []
    seen_values: set[str] = set()
    warnings: list[str] = []

    def overlaps(a: int, b: int) -> bool:
        return any(not (b <= s or a >= e) for s, e in covered_spans)

    # Pass 1: explicit assignments "sym = val unit"
    for m in _ASSIGN_RE.finditer(clean_q):
        sym, num_s, unit_s = m.group(1), m.group(2), m.group(3)
        raw_val = _clean_num_value(num_s, unit_s)
        if not raw_val or raw_val in seen_values:
            covered_spans.append((m.start(), m.end()))
            continue
        ctx = clean_q[max(0, m.start() - 55) : m.start()]
        q = _match_quantity(sym, raw_val, ctx, full_low, quantities, used_qs)
        if q:
            used_qs.add(q["id"])
            seen_values.add(raw_val)
            rows.append({"q": q["id"], "value": raw_val})
            covered_spans.append((m.start(), m.end()))

    # Pass 2: standalone "number unit" in text
    for m in _NUM_UNIT_RE.finditer(clean_q):
        if overlaps(m.start(), m.end()):
            continue
        num_s, unit_s = m.group(1), m.group(2)
        if unit_s == "%":
            continue
        raw_val = _clean_num_value(num_s, unit_s)
        if raw_val in seen_values:
            continue
        ctx = clean_q[max(0, m.start() - 55) : m.start()]
        q = _match_quantity(None, raw_val, ctx, full_low, quantities, used_qs)
        if q:
            used_qs.add(q["id"])
            seen_values.add(raw_val)
            rows.append({"q": q["id"], "value": raw_val})
            covered_spans.append((m.start(), m.end()))

    # Promote single-state gas variables (p, V, T) -> (p_start, V_start, T_start) when a second state appears
    if any(q in used_qs for q in ("V_end", "p_end", "T_end")):
        promo = {"p": "p_start", "V": "V_start", "T": "T_start"}
        q_ids = {q["id"] for q in quantities}
        for row in rows:
            target_q = promo.get(row["q"])
            if target_q and target_q in q_ids and target_q not in used_qs:
                used_qs.discard(row["q"])
                row["q"] = target_q
                used_qs.add(target_q)

    # Infer implicit physical facts stated in prose ("starter fra hvile", "koge vand", "fryser", etc.)
    q_ids = {q["id"] for q in quantities}
    if any(w in full_low for w in ("starter fra hvile", "starts from rest", "slippes fra hvile", "from rest", "from a standstill")):
        if "v0" in q_ids and "v0" not in used_qs:
            rows.append({"q": "v0", "value": "0 m/s"})
            used_qs.add("v0")
    if any(w in full_low for w in ("kommer til standsning", "til standsning", "står stille", "comes to a stop", "comes to rest", "until it stops")):
        if "v" in q_ids and "v" not in used_qs:
            rows.append({"q": "v", "value": "0 m/s"})
            used_qs.add("v")
    if any(w in full_low for w in ("vand", "water")):
        if "V" in used_qs and "m" not in used_qs and "rho" in q_ids and "rho" not in used_qs:
            rows.append({"q": "rho", "value": "1000 kg/m^3"})
            used_qs.add("rho")
        if "c" in q_ids and "c" not in used_qs and any(w in full_low for w in ("koge", "boil", "opvarm", "afkøl", "fryse", "fryser", "varme")):
            rows.append({"q": "c", "value": "4186 J/(kg*K)"})
            used_qs.add("c")
        if "T_end" in q_ids and "T_end" not in used_qs:
            if any(w in full_low for w in ("koge", "koger", "boil")):
                rows.append({"q": "T_end", "value": "100 °C"})
                used_qs.add("T_end")
            elif any(w in full_low for w in ("fryse", "fryser", "freeze", "til is")):
                rows.append({"q": "T_end", "value": "0 °C"})
                used_qs.add("T_end")
        if "T_start" not in used_qs and "T_c" in used_qs and "T_end" in used_qs and "T_start" in q_ids:
            for row in rows:
                if row["q"] == "T_c":
                    row["q"] = "T_start"
                    used_qs.add("T_start")
                    break
        if "T_start" not in used_qs and "T_h" in used_qs and "T_end" in used_qs and "T_start" in q_ids:
            for row in rows:
                if row["q"] == "T_h":
                    row["q"] = "T_start"
                    used_qs.add("T_start")
                    break
    if "gamma" in q_ids and "gamma" not in used_qs:
        if any(w in full_low for w in ("enatomig", "monoatomic", "monatomic")):
            rows.append({"q": "gamma", "value": "1.667"})
            used_qs.add("gamma")
        elif any(w in full_low for w in ("toatomig", "diatomic")):
            rows.append({"q": "gamma", "value": "1.4"})
            used_qs.add("gamma")

    # Expand safe alias groups so duplicate fields (e.g. t/t_fall, dx/h_fall/y0, a/a_t, Q_ch/q)
    # are all populated by default and the user doesn't have to guess which one a formula uses.
    is_fridge = any(w in full_low for w in ("køleskab", "fryser", "varmepumpe", "cop", "k_r"))
    alias_groups: list[tuple[str, ...]] = [
        ("t", "t_fall", "t_f"),
        ("dx", "h_fall", "h", "y0"),
        ("v0", "v0p"),
        ("a", "a_t", "a_tot"),
        ("Q_ch", "q", "q_t"),
        ("R", "R_el"),
    ]
    if not is_fridge:
        alias_groups.append(("P", "P_el"))
    by_q_cur = {r["q"]: r["value"] for r in rows}
    for grp in alias_groups:
        present = [g for g in grp if g in by_q_cur]
        if len(present) == 1:
            val = by_q_cur[present[0]]
            for g in grp:
                if g in q_ids and g not in used_qs:
                    rows.append({"q": g, "value": val})
                    used_qs.add(g)
                    by_q_cur[g] = val

    # Temperature expansion: if two distinct temperatures are given, fill all temperature pairs
    # (T_start/T_end, T_h/T_c, T_body/T_surr) so every thermal formula works automatically.
    temp_qs = [r for r in rows if r["q"] in ("T", "T_start", "T_end", "T_h", "T_c", "T_body", "T_surr")]
    uniq_temps: list[tuple[float, str]] = []
    for r in temp_qs:
        try:
            tk = parse_quantity(r["value"], "K")
        except Exception:
            continue
        if all(abs(tk - k0) > 1e-6 for k0, _ in uniq_temps):
            uniq_temps.append((tk, r["value"]))
    if len(uniq_temps) >= 2:
        t_first, t_second = uniq_temps[0][1], uniq_temps[1][1]
        t_cool, t_warm = (uniq_temps[0][1], uniq_temps[1][1]) if uniq_temps[0][0] <= uniq_temps[1][0] else (uniq_temps[1][1], uniq_temps[0][1])
        for a_id, b_id, a_val, b_val in (
            ("T_start", "T_end", t_first, t_second),
            ("T_h", "T_c", t_warm, t_cool),
            ("T_body", "T_surr", t_warm, t_cool),
        ):
            if a_id in q_ids and b_id in q_ids:
                if a_id not in used_qs:
                    rows.append({"q": a_id, "value": a_val})
                    used_qs.add(a_id)
                if b_id not in used_qs:
                    rows.append({"q": b_id, "value": b_val})
                    used_qs.add(b_id)
    elif len(uniq_temps) == 1:
        t_only = uniq_temps[0][1]
        for tid in ("T", "T_start", "T_body"):
            if tid in q_ids and tid not in used_qs:
                rows.append({"q": tid, "value": t_only})
                used_qs.add(tid)

    if not rows:
        warnings.append("Fandt ingen genkendelige værdier i spørgsmålsteksten. Prøv at markere spørgsmålet med musen.")
    return rows, warnings


def parse_options(answer_text: str) -> list[dict]:
    """Parse multiple-choice options A..J from answer_text."""
    if not answer_text:
        return []
    out: list[dict] = []
    for m in _MC_OPT_RE.finditer(answer_text):
        letter = m.group(1)
        body = re.sub(r"\s+", " ", m.group(2)).strip()
        val_raw = None
        sym = None
        am = _ASSIGN_RE.search(body)
        if am:
            sym = am.group(1)
            val_raw = _clean_num_value(am.group(2), am.group(3))
        else:
            nm = _NUM_UNIT_RE.search(body)
            if nm:
                val_raw = _clean_num_value(nm.group(1), nm.group(2))
        out.append({"letter": letter, "text": body[:120], "sym": sym, "value": val_raw, "matched": False, "match_label": None})
    return out


def match_options_with_derived(
    options: list[dict], derived: list[dict], q_units: dict[str, str] | None = None
) -> list[dict]:
    """Annotate parsed options that numerically match any solver-derived quantity (value + optional ± unc)."""
    if not options or not derived:
        return options
    q_units = q_units or {}
    parsed_derived: list[tuple[dict, str, float, float | None]] = []
    for d in derived:
        disp = d.get("display", "")
        clean_disp = re.sub(r"·10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)", lambda m: "e" + m.group(1).translate(_SUP_TRANS), disp).strip("() ")
        # "(2.04e4 ± 2.1e3) N" -> "2.04e4 ± 2.1e3 N"
        clean_disp = re.sub(r"^\(([^()]+)\)\s*", r"\1 ", clean_disp)
        unit = q_units.get(d.get("q", ""), "")
        if not unit:
            m_u = re.search(r"([A-Za-zΩµμ°/%][A-Za-z0-9Ωµμ°/*^·\-]*)\s*$", clean_disp)
            unit = m_u.group(1).strip() if m_u else ""
        try:
            d_mag, d_unc = parse_quantity_with_uncertainty(clean_disp, unit)
            parsed_derived.append((d, unit, d_mag, d_unc))
        except Exception:
            continue

    out = [{**raw_opt, "matched": False, "match_label": None, "_rel": 1.0} for raw_opt in options]
    # For each derived value, pick ONLY the single closest matching option within 1.5%
    # (prevents matching both the exact answer D=265 N and a nearby distractor C=258 N).
    for d, unit, d_mag, d_unc in parsed_derived:
        best_idx: int | None = None
        best_rel = 0.015
        for idx, opt in enumerate(out):
            if not opt.get("value"):
                continue
            try:
                o_mag, o_unc = parse_quantity_with_uncertainty(opt["value"], unit)
            except Exception:
                continue
            denom = max(abs(d_mag), 1e-12)
            rel = min(abs(o_mag - d_mag) / denom, abs(abs(o_mag) - abs(d_mag)) / denom)
            if rel > best_rel:
                continue
            # If both option and derived carry ± uncertainty, require uncertainty to match too
            if o_unc is not None and d_unc is not None and d_unc > 0:
                if abs(o_unc - d_unc) / d_unc > 0.12:
                    continue
            best_rel = rel
            best_idx = idx
        if best_idx is not None and best_rel < out[best_idx]["_rel"]:
            out[best_idx]["matched"] = True
            out[best_idx]["match_label"] = f"{d['label']} ({d['display']})"
            out[best_idx]["_rel"] = best_rel

    for opt in out:
        opt.pop("_rel", None)
    return out


def _run_simtool_extras(question_text: str, rows: list[dict], chosen_topics: list[str]) -> list[dict]:
    """Run deterministic simtools (projectile in E-field, relative % uncertainty, machines) for extra derived results."""
    extras: list[dict] = []
    by_q = {r["q"]: r["value"] for r in rows}
    low = strip_bilingual_duplicate(question_text).lower()

    # 1. Falling / launched body in vertical electric field (simtools.projectile)
    h_val = by_q.get("dx") or by_q.get("h_fall") or by_q.get("h") or by_q.get("y0")
    t_val = by_q.get("t") or by_q.get("t_fall")
    q_val = by_q.get("Q_ch") or by_q.get("q")
    m_val = by_q.get("m")
    if h_val and t_val and ("electric_field" in chosen_topics or "elektrisk felt" in low) and q_val and m_val:
        try:
            pr = simtools.projectile({
                "gravity": True,
                "field": True,
                "v0": by_q.get("v0", "0 m/s"),
                "theta": "-90°",
                "h0": h_val,
                "h1": "0 m",
                "t": t_val,
                "m": m_val,
                "q": q_val,
            })
            sol = (pr.get("solutions") or [{}])[0].get("values", {})
            for k, label, unit in (("a", "Acceleration", "m/s^2"), ("v1", "Slutfart", "m/s"), ("E", "Elektrisk felt", "V/m")):
                v = sol.get(k)
                if v is not None:
                    extras.append({"q": f"sim_{k}", "label": label, "display": f"{v:.4g} {unit}", "unit": unit})
        except Exception:
            pass

    # 2. Relative % uncertainty propagation (e.g. R = rho * l / A with 2%, 3%, 1%)
    if any(w in low for w in ("relativ usikkerhed", "relative uncertainty", "relative uncertainties", "usikkerheden på")):
        pcts = [float(m.group(1).replace(",", ".")) for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*%", low)]
        if len(pcts) >= 2:
            import math
            quad = math.hypot(*pcts)
            worst = sum(pcts)
            extras.append({"q": "sim_rel_unc", "label": "Samlet relativ usikkerhed", "display": f"{quad:.3g} %", "unit": "%"})
            extras.append({"q": "sim_rel_unc_max", "label": "Værste tilfælde", "display": f"{worst:.3g} %", "unit": "%"})

    return extras


def analyze_text(
    question_text: str,
    answer_text: str = "",
    topic_ids: list[str] | None = None,
    inherited_rows: list[dict] | None = None,
) -> dict:
    """Pure text analysis pipeline (also directly unit-testable without a PDF)."""
    warnings: list[str] = []
    question_text = normalize_pdf_text(question_text)
    answer_text = normalize_pdf_text(answer_text)
    if not answer_text and question_text:
        question_text, answer_text = split_question_and_answers(question_text)

    suggested = classify_topics(question_text)
    chosen_ids = [tid for tid in (topic_ids or []) if get_topic(tid)]
    if not chosen_ids:
        chosen_ids = [t["id"] for t in suggested]

    selected_topics = [get_topic(tid) for tid in chosen_ids]
    selected_topics = [t for t in selected_topics if t is not None]

    rows, val_warnings = extract_values(question_text, selected_topics)
    if inherited_rows:
        have = {r["q"] for r in rows}
        for r in inherited_rows:
            if r["q"] not in have:
                rows.append(r)
                have.add(r["q"])
        if rows:
            val_warnings = []
    warnings.extend(val_warnings)

    options = parse_options(answer_text)
    derived: list[dict] = []
    q_units = {q["id"]: q.get("unit", "") for t in selected_topics for q in t.get("quantities", [])}
    if selected_topics and rows:
        known = {r["q"]: r["value"] for r in rows}
        try:
            res = calc.explore_many(selected_topics, known)
            derived = res.get("derived", [])
        except Exception:
            derived = []
    extras = _run_simtool_extras(question_text, rows, chosen_ids)
    for ex in extras:
        q_units[ex["q"]] = ex["unit"]
    all_derived = derived + extras
    if all_derived:
        options = match_options_with_derived(options, all_derived, q_units)

    return {
        "question_text": question_text,
        "answer_text": answer_text,
        "topics": suggested,
        "chosen_topics": chosen_ids,
        "rows": rows,
        "options": options,
        "derived_count": len(all_derived),
        "sim": recommend_sim(question_text),
        "warnings": warnings,
    }


def analyze_question(
    set_id: str,
    n: int,
    question_box: list[float] | None = None,
    answer_box: list[float] | None = None,
    topic_ids: list[str] | None = None,
) -> dict:
    """Analyze a cut-out question in an exam set."""
    s = examsets.get_set(set_id)
    q = next((x for x in s["questions"] if x["n"] == n), None)
    if not q:
        raise KeyError(n)

    q_sub = examsets._valid_box(question_box) if question_box else None
    a_sub = examsets._valid_box(answer_box) if answer_box else None
    warnings: list[str] = []

    pdf_path = examsets.set_dir(set_id) / "source.pdf"
    has_pdf_cut = bool(q.get("page") and q.get("box") and pdf_path.is_file())
    crop_path = examsets.set_dir(set_id) / "img" / q["crop"] if q.get("crop") else None

    q_text = ""
    a_text = ""

    if has_pdf_cut:
        qbox = tuple(float(x) for x in q["box"])
        if q_sub or a_sub:
            q_text = extract_pdf_text(pdf_path, int(q["page"]), _sub_box_on_page(qbox, q_sub))
            if a_sub:
                a_text = extract_pdf_text(pdf_path, int(q["page"]), _sub_box_on_page(qbox, a_sub))
        else:
            full = extract_pdf_text(pdf_path, int(q["page"]), qbox)
            q_text, a_text = split_question_and_answers(full)

    if not q_text and crop_path and crop_path.is_file():
        if q_sub or a_sub:
            q_text, w1 = ocr_image_fallback(crop_path, q_sub)
            if w1:
                warnings.append(w1)
            if a_sub:
                a_text, w2 = ocr_image_fallback(crop_path, a_sub)
                if w2 and w2 not in warnings:
                    warnings.append(w2)
        else:
            full, w1 = ocr_image_fallback(crop_path, None)
            if w1:
                warnings.append(w1)
            q_text, a_text = split_question_and_answers(full)

    if not q_text and not warnings:
        warnings.append("Kunne ikke læse nogen tekst fra opgaven. Klip opgaven ud fra PDF'en eller markér spørgsmålet.")

    # Inherit values and topics from question n-1 if this is a continuation question
    inherited_rows: list[dict] | None = None
    eff_topics = topic_ids
    low_q = q_text.lower()
    if n > 1 and any(w in low_q for w in ("fortsættelse", "continuation", "forrige opgave", "previous question")):
        if any(x["n"] == n - 1 for x in s["questions"]):
            try:
                prev = analyze_question(set_id, n - 1)
                inherited_rows = prev.get("rows") or None
                if not eff_topics and prev.get("chosen_topics"):
                    eff_topics = prev["chosen_topics"]
            except Exception:
                pass

    res = analyze_text(q_text, a_text, topic_ids=eff_topics, inherited_rows=inherited_rows)
    res["warnings"] = warnings + [w for w in res["warnings"] if w not in warnings]
    return res
