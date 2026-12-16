"""Exam sets: a PDF the student opens and works through, kept only on this computer.

There is no analysis of the PDF. The student builds the structure: they cut questions out of the
pages with a selection rectangle (or create a numbered question without a cut-out) and link their
work to a question – chosen answer, their own answer key, notes, task-solver sessions and drafts.

Everything lives in the user's data folder (never in the repo, never uploaded anywhere),
under ``data_root()/exam_sets/<id>/``::

    source.pdf     the file as opened
    set.json       title, filename, page count, questions (number, title, page, box, cut-out image)
    work.json      the student's work: answers, keys, notes, solver sessions, drafts, open tabs
    img/           page images (p3.png, rendered on first view) and cut-outs (c1a2b3c4.png)

Files are written atomically (write to .tmp, then rename), so a crash never leaves half a file.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import sys
import threading
import time
import uuid
from pathlib import Path

MAX_BYTES = 100 * 1024 * 1024
RENDER_SCALE = 2.0  # 144 dpi: sharp on a normal screen
ID_RE = re.compile(r"^[0-9a-f]{16}$")
IMG_RE = re.compile(r"^(p\d+|[cs][0-9a-f]{8})\.png$")  # p = page, c = cut-out, s = screenshot
MAX_IMAGE_BYTES = 20 * 1024 * 1024
LETTERS = set("ABCDEFGHIJ")


# PDFium is not thread-safe, and FastAPI serves requests from a thread pool: several page images
# requested at once crashed the whole server (segfault). Every PDFium call goes through this lock.
_PDFIUM = threading.Lock()


class ExamSetError(Exception):
    """A Danish message for the student."""


# ------------------------------------------------------------------------------------ storage

def data_root() -> Path:
    """The user's own data folder (PHYSIX_DATA overrides it, e.g. in tests)."""
    if env := os.environ.get("PHYSIX_DATA"):
        return Path(env)
    if sys.platform == "win32":
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    return base / "physix"


def sets_dir() -> Path:
    return data_root() / "exam_sets"


def set_dir(set_id: str) -> Path:
    if not ID_RE.match(set_id):
        raise KeyError(set_id)
    return sets_dir() / set_id


def _read(path: Path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def _write(path: Path, data) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def _empty_work(now: float) -> dict:
    # "pages": one document per page, keyed "q:7" (question 7) or "d:<id>" (draft), as a list of blocks.
    # "texts", "notes" and "solver" are the older per-question fields; the UI moves them into "pages".
    return {"answers": {}, "keys": {}, "notes": {}, "texts": {}, "topics": {}, "solver": {}, "pages": {}, "drafts": [],
            "opened": [], "tabs": [], "active": None, "opened_at": now, "saved_at": None}


BLOCK_KINDS = {"text", "solver", "convert", "formula", "sim"}
MAX_SIM_STATE = 200_000  # characters of JSON
MAX_BLOCKS = 200


def _blocks(v) -> list[dict]:
    """A page's blocks, cleaned: text (markdown), solver (a task-solver session), convert (a unit conversion)
    or formula (a pinned formula with values)."""
    if not isinstance(v, list):
        return []
    out: list[dict] = []
    for b in v[:MAX_BLOCKS]:
        if not isinstance(b, dict) or b.get("kind") not in BLOCK_KINDS or not b.get("id"):
            continue
        block = {"id": str(b["id"])[:40], "kind": b["kind"]}
        if b["kind"] == "text":
            block["text"] = str(b.get("text", ""))
        elif b["kind"] == "solver":
            block["session"] = b.get("session") if isinstance(b.get("session"), dict) else {"rows": [], "target": ""}
        elif b["kind"] == "formula":  # a formula pinned at the top, with the values typed for its symbols
            vals = b.get("values") if isinstance(b.get("values"), dict) else {}
            block["topic"] = str(b.get("topic", ""))[:40]
            block["formula"] = str(b.get("formula", ""))[:80]
            block["values"] = {str(k)[:40]: str(v)[:80] for k, v in list(vals.items())[:30]}
        elif b["kind"] == "sim":  # a simulator on the page, with its own settings
            state = b.get("state") if isinstance(b.get("state"), dict) else {}
            block["topic"] = str(b.get("topic", ""))[:40]
            block["sim"] = str(b.get("sim", ""))[:40]
            block["state"] = state if len(json.dumps(state)) <= MAX_SIM_STATE else {}
        else:
            c = b.get("conv") if isinstance(b.get("conv"), dict) else {}
            block["conv"] = {k: str(c.get(k, ""))[:80] for k in ("q", "from", "to")}
        out.append(block)
    return out


# ------------------------------------------------------------------------------------ open a PDF

def open_pdf(data: bytes, filename: str) -> str:
    """Store the PDF and return the set id (the same file opens the same set, with its work)."""
    import pypdfium2 as pdfium

    if len(data) > MAX_BYTES:
        raise ExamSetError("Filen er for stor (over 100 MB).")
    if not data.startswith(b"%PDF"):
        raise ExamSetError("Filen er ikke en PDF.")
    set_id = hashlib.sha256(data).hexdigest()[:16]
    d = set_dir(set_id)
    if (d / "set.json").exists():
        _touch(set_id)
        return set_id
    (d / "img").mkdir(parents=True, exist_ok=True)
    (d / "source.pdf").write_bytes(data)
    try:
        with _PDFIUM:
            doc = pdfium.PdfDocument(str(d / "source.pdf"))
            pages = len(doc)
            doc.close()
    except Exception as exc:  # noqa: BLE001 - a broken file is a message, not a crash
        shutil.rmtree(d, ignore_errors=True)
        raise ExamSetError("Filen kunne ikke åbnes som PDF.") from exc
    if pages == 0:
        shutil.rmtree(d, ignore_errors=True)
        raise ExamSetError("PDF'en har ingen sider.")
    now = time.time()
    _write(d / "set.json", {"id": set_id, "title": Path(filename).stem or "Eksamenssæt", "filename": filename,
                            "pages": pages, "created": now, "questions": []})
    _write(d / "work.json", _empty_work(now))
    return set_id


def create_blank(title: str = "") -> str:
    """A set without a PDF – for an exam on paper. It starts with one empty page, Opgave 1."""
    now = time.time()
    set_id = hashlib.sha256(f"blank-{now}-{uuid.uuid4()}".encode()).hexdigest()[:16]
    d = set_dir(set_id)
    (d / "img").mkdir(parents=True, exist_ok=True)
    title = str(title).strip()[:80] or time.strftime("Eksamen %d.%m.%Y")
    _write(d / "set.json", {"id": set_id, "title": title, "filename": "", "pages": 0, "created": now,
                            "questions": [{"n": 1, "title": "", "page": None, "box": None, "crop": None}]})
    w = _empty_work(now)
    w.update(tabs=["q:1"], active="q:1", opened=[1])
    _write(d / "work.json", w)
    return set_id


def page_image(set_id: str, page: int) -> Path:
    """The page as PNG, rendered the first time it is needed (1-based page number)."""
    import pypdfium2 as pdfium

    s = _set(set_id)
    if not 1 <= page <= s["pages"]:
        raise KeyError(page)
    out = set_dir(set_id) / "img" / f"p{page}.png"
    if out.exists():
        return out
    with _PDFIUM:
        if not out.exists():  # another request may have rendered it while we waited
            out.parent.mkdir(parents=True, exist_ok=True)
            doc = pdfium.PdfDocument(str(set_dir(set_id) / "source.pdf"))
            try:
                img = doc[page - 1].render(scale=RENDER_SCALE).to_pil()
            finally:
                doc.close()
            tmp = out.with_name(f"{out.stem}.{threading.get_ident()}.tmp")
            img.save(tmp, format="PNG")
            os.replace(tmp, out)
    return out


def image_path(set_id: str, name: str) -> Path:
    if not IMG_RE.match(name):
        raise KeyError(name)
    if name.startswith("p"):
        return page_image(set_id, int(name[1:-4]))
    p = set_dir(set_id) / "img" / name
    if not p.is_file():
        raise KeyError(name)
    return p


# ------------------------------------------------------------------------------------ questions (made by the student)

def _set(set_id: str) -> dict:
    s = _read(set_dir(set_id) / "set.json")
    if s is None:
        raise KeyError(set_id)
    return s


def _valid_box(box) -> tuple[float, float, float, float]:
    """A selection on a page as fractions of its width/height: (left, top, right, bottom)."""
    try:
        l, t, r, b = (float(x) for x in box)
    except (TypeError, ValueError) as exc:
        raise ExamSetError("Udsnittet er ugyldigt.") from exc
    l, r = sorted((max(0.0, min(1.0, l)), max(0.0, min(1.0, r))))
    t, b = sorted((max(0.0, min(1.0, t)), max(0.0, min(1.0, b))))
    if r - l < 0.02 or b - t < 0.01:
        raise ExamSetError("Udsnittet er for lille. Træk en større ramme om opgaven.")
    return l, t, r, b


def _cut(set_id: str, page: int, box: tuple[float, float, float, float]) -> str:
    """Cut the box out of the page image and return the image name."""
    from PIL import Image

    with Image.open(page_image(set_id, page)) as img:
        w, h = img.size
        l, t, r, b = box
        crop = img.crop((round(l * w), round(t * h), round(r * w), round(b * h)))
        name = f"c{uuid.uuid4().hex[:8]}.png"
        crop.save(set_dir(set_id) / "img" / name)
    return name


def _drop_image(set_id: str, name: str | None) -> None:
    if name and IMG_RE.match(name) and name[0] in "cs":
        (set_dir(set_id) / "img" / name).unlink(missing_ok=True)


def add_question(set_id: str, n: int | None = None, title: str = "", page: int | None = None, box=None) -> dict:
    """A new question; with page + box it gets a cut-out of that part of the page."""
    s = _set(set_id)
    used = {q["n"] for q in s["questions"]}
    n = int(n) if n else (max(used, default=0) + 1)
    if n < 1 or n > 999:
        raise ExamSetError("Opgavenummeret skal være mellem 1 og 999.")
    if n in used:
        raise ExamSetError(f"Opgave {n} findes allerede. Vælg et andet nummer.")
    q = {"n": n, "title": str(title).strip()[:80], "page": None, "box": None, "crop": None}
    if page is not None and box is not None:
        page = int(page)
        if not 1 <= page <= s["pages"]:
            raise ExamSetError("Siden findes ikke i PDF'en.")
        q["page"], q["box"] = page, list(_valid_box(box))
        q["crop"] = _cut(set_id, page, tuple(q["box"]))
    s["questions"] = sorted(s["questions"] + [q], key=lambda x: x["n"])
    _write(set_dir(set_id) / "set.json", s)
    return q


def update_question(set_id: str, n: int, *, new_n: int | None = None, title: str | None = None,
                    page: int | None = None, box=None, clear_box: bool = False) -> dict:
    s = _set(set_id)
    q = next((x for x in s["questions"] if x["n"] == n), None)
    if q is None:
        raise KeyError(n)
    if title is not None:
        q["title"] = str(title).strip()[:80]
    if clear_box:
        _drop_image(set_id, q.get("crop"))
        q.update(page=None, box=None, crop=None)
    elif page is not None and box is not None:
        page = int(page)
        if not 1 <= page <= s["pages"]:
            raise ExamSetError("Siden findes ikke i PDF'en.")
        new_box = list(_valid_box(box))
        _drop_image(set_id, q.get("crop"))
        q.update(page=page, box=new_box, crop=_cut(set_id, page, tuple(new_box)))
    if new_n is not None and int(new_n) != n:
        new_n = int(new_n)
        if not 1 <= new_n <= 999:
            raise ExamSetError("Opgavenummeret skal være mellem 1 og 999.")
        if any(x["n"] == new_n for x in s["questions"]):
            raise ExamSetError(f"Opgave {new_n} findes allerede.")
        q["n"] = new_n
        _renumber_work(set_id, n, new_n)
    s["questions"] = sorted(s["questions"], key=lambda x: x["n"])
    _write(set_dir(set_id) / "set.json", s)
    return q


def delete_question(set_id: str, n: int) -> None:
    """Remove a question, its cut-out and the work linked to it (drafts are kept, just unlinked)."""
    s = _set(set_id)
    q = next((x for x in s["questions"] if x["n"] == n), None)
    if q is None:
        raise KeyError(n)
    _drop_image(set_id, q.get("crop"))
    for name in q.get("images", []):
        _drop_image(set_id, name)
    s["questions"] = [x for x in s["questions"] if x["n"] != n]
    _write(set_dir(set_id) / "set.json", s)
    w = work(set_id)
    for k in ("answers", "keys", "notes", "texts", "topics", "solver"):
        w.get(k, {}).pop(str(n), None)
    w.get("pages", {}).pop(f"q:{n}", None)
    for d in w.get("drafts", []):
        if d.get("question") == n:
            d["question"] = None
    w["opened"] = [x for x in w.get("opened", []) if x != n]
    w["tabs"] = [t for t in w.get("tabs", []) if t != f"q:{n}"]
    if w.get("active") == f"q:{n}":
        w["active"] = w["tabs"][0] if w["tabs"] else None
    _write(set_dir(set_id) / "work.json", w)


def add_image(set_id: str, n: int, data: bytes) -> dict:
    """A screenshot or photo pasted onto a question's page. Stored as PNG next to the set."""
    from io import BytesIO

    from PIL import Image, UnidentifiedImageError

    if len(data) > MAX_IMAGE_BYTES:
        raise ExamSetError("Billedet er for stort (over 20 MB).")
    s = _set(set_id)
    q = next((x for x in s["questions"] if x["n"] == n), None)
    if q is None:
        raise KeyError(n)
    try:
        with Image.open(BytesIO(data)) as img:
            img.load()
            if img.mode not in ("RGB", "RGBA", "L", "LA"):
                img = img.convert("RGBA")
            name = f"s{uuid.uuid4().hex[:8]}.png"
            img.save(set_dir(set_id) / "img" / name, format="PNG")
    except (UnidentifiedImageError, OSError) as exc:
        raise ExamSetError("Filen er ikke et billede (PNG, JPEG, GIF eller WebP).") from exc
    q.setdefault("images", []).append(name)
    _write(set_dir(set_id) / "set.json", s)
    return q


def delete_image(set_id: str, n: int, name: str) -> dict:
    s = _set(set_id)
    q = next((x for x in s["questions"] if x["n"] == n), None)
    if q is None or name not in q.get("images", []):
        raise KeyError(name)
    q["images"].remove(name)
    _drop_image(set_id, name)
    _write(set_dir(set_id) / "set.json", s)
    return q


def _renumber_work(set_id: str, old: int, new: int) -> None:
    w = work(set_id)
    for k in ("answers", "keys", "notes", "texts", "topics", "solver"):
        if str(old) in w.get(k, {}):
            w[k][str(new)] = w[k].pop(str(old))
    if f"q:{old}" in w.get("pages", {}):
        w["pages"][f"q:{new}"] = w["pages"].pop(f"q:{old}")
    for d in w.get("drafts", []):
        if d.get("question") == old:
            d["question"] = new
    w["opened"] = [new if x == old else x for x in w.get("opened", [])]
    w["tabs"] = [f"q:{new}" if t == f"q:{old}" else t for t in w.get("tabs", [])]
    if w.get("active") == f"q:{old}":
        w["active"] = f"q:{new}"
    _write(set_dir(set_id) / "work.json", w)


# ------------------------------------------------------------------------------------ the student's work

def work(set_id: str) -> dict:
    w = _read(set_dir(set_id) / "work.json") or _empty_work(time.time())
    for k, v in _empty_work(0).items():  # files from an earlier version lack newer keys
        w.setdefault(k, v)
    return w


def _touch(set_id: str) -> None:
    w = work(set_id)
    w["opened_at"] = time.time()
    _write(set_dir(set_id) / "work.json", w)


def get_set(set_id: str) -> dict:
    return _set(set_id) | {"work": work(set_id)}


def list_sets() -> list[dict]:
    out = []
    root = sets_dir()
    if not root.exists():
        return out
    for d in root.iterdir():
        s = _read(d / "set.json")
        if not s or not ID_RE.match(d.name):
            continue
        w = work(d.name)
        keys = w.get("keys", {})
        checked = [n for n, k in keys.items() if k and w["answers"].get(n)]
        out.append({k: s[k] for k in ("id", "title", "filename", "pages")}
                   | {"n_questions": len(s["questions"]), "n_answered": len([v for v in w["answers"].values() if v]),
                      "n_checked": len(checked), "n_right": len([n for n in checked if w["answers"][n] == keys[n]]),
                      "opened_at": w.get("opened_at") or s.get("created", 0)})
    return sorted(out, key=lambda x: -x["opened_at"])


def _letters(v) -> str:
    """'b, a' -> 'A,B'; anything that is not A–J is dropped."""
    return ",".join(sorted({c for c in str(v).upper() if c in LETTERS}))


def _topic_ids(v) -> list[str]:
    """The topics a question belongs to: unique non-empty names, at most 10, each at most 40 chars."""
    if not isinstance(v, list):
        return []
    out: list[str] = []
    for x in v:
        s = str(x).strip()[:40]
        if s and s not in out:
            out.append(s)
        if len(out) == 10:
            break
    return out


def save_work(set_id: str, data: dict) -> dict:
    """Replace the student's work for a set (the UI sends everything; saving is idempotent)."""
    s = _set(set_id)
    valid = {str(q["n"]) for q in s["questions"]}
    nums = {q["n"] for q in s["questions"]}
    w = work(set_id)
    w["answers"] = {k: _letters(v) for k, v in (data.get("answers") or {}).items() if k in valid and _letters(v)}
    w["keys"] = {k: _letters(v) for k, v in (data.get("keys") or {}).items() if k in valid and _letters(v)}
    w["notes"] = {k: str(v) for k, v in (data.get("notes") or {}).items() if k in valid and str(v).strip()}
    w["texts"] = {k: str(v) for k, v in (data.get("texts") or {}).items() if k in valid and str(v).strip()}
    w["topics"] = {k: _topic_ids(v) for k, v in (data.get("topics") or {}).items()
                   if k in valid and _topic_ids(v)}
    w["solver"] = {k: v for k, v in (data.get("solver") or {}).items()
                   if k in valid and isinstance(v, dict) and (v.get("attached") or v.get("rows") or v.get("target"))}
    w["drafts"] = [{"id": str(x["id"])[:40], "title": str(x.get("title", ""))[:80], "text": str(x.get("text", "")),
                    "question": x.get("question") if x.get("question") in nums else None}
                   for x in (data.get("drafts") or []) if isinstance(x, dict) and x.get("id")]
    draft_ids = {d["id"] for d in w["drafts"]}
    w["pages"] = {k: _blocks(v) for k, v in (data.get("pages") or {}).items()
                  if (k.startswith("q:") and k[2:] in valid) or (k.startswith("d:") and k[2:] in draft_ids)}
    if isinstance(data.get("tabs"), list):
        w["tabs"] = [str(t)[:80] for t in data["tabs"]][:40]
        w["active"] = data.get("active") if data.get("active") in w["tabs"] else (w["tabs"][0] if w["tabs"] else None)
    if isinstance(data.get("opened"), list):
        w["opened"] = [n for n in data["opened"] if n in nums]
    w["saved_at"] = w["opened_at"] = time.time()
    _write(set_dir(set_id) / "work.json", w)
    return w


def rename_set(set_id: str, title: str) -> dict:
    s = _set(set_id)
    title = str(title).strip()[:80]
    if not title:
        raise ExamSetError("Navnet må ikke være tomt.")
    s["title"] = title
    _write(set_dir(set_id) / "set.json", s)
    return s


def reset_work(set_id: str) -> dict:
    """Start the set over: keep the PDF and the cut-out questions, clear all answers and work."""
    _set(set_id)
    w = _empty_work(time.time())
    _write(set_dir(set_id) / "work.json", w)
    return w


def delete_set(set_id: str) -> None:
    shutil.rmtree(set_dir(set_id), ignore_errors=True)
