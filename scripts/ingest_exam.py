"""Render an exam PDF to page images and write a draft question YAML.

Requires poppler-utils (pdftotext, pdftoppm) – available in the nix dev shell.

    uv run python scripts/ingest_exam.py "docs/exam_sets/201705 English - Exam.pdf" 2017-05

Writes data/figures/<id>/p<N>.png for every page and data/exams/<id>.draft.yaml with
the raw text of each question. The draft must be cleaned up by hand (or with the
ingest-exam skill) and saved as data/exams/<id>.yaml.
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
Q_RE = re.compile(r"(?:Spørgsmål/)?(?:Spørgsmål|Question)s?\s+(\d+)\.", re.I)


def page_count(pdf: Path) -> int:
    out = subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True, check=True).stdout
    return int(re.search(r"Pages:\s+(\d+)", out).group(1))


def page_text(pdf: Path, page: int) -> str:
    return subprocess.run(["pdftotext", "-layout", "-f", str(page), "-l", str(page), str(pdf), "-"],
                          capture_output=True, text=True, check=True).stdout


def main(pdf_arg: str, exam_id: str, dpi: int = 110) -> None:
    pdf = (ROOT / pdf_arg).resolve() if not Path(pdf_arg).is_absolute() else Path(pdf_arg)
    fig_dir = ROOT / "data" / "figures" / exam_id
    fig_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(["pdftoppm", "-r", str(dpi), "-png", str(pdf), str(fig_dir / "p")], check=True)
    # pdftoppm pads page numbers (p-01.png); normalise to p1.png
    for f in fig_dir.glob("p-*.png"):
        f.rename(fig_dir / f"p{int(f.stem.split('-')[1])}.png")

    questions = []
    for page in range(1, page_count(pdf) + 1):
        text = page_text(pdf, page)
        hits = list(Q_RE.finditer(text))  # some exams put several questions on one page
        for i, m in enumerate(hits):
            end = hits[i + 1].start() if i + 1 < len(hits) else len(text)
            body = "\n".join(line.rstrip() for line in text[m.end():end].splitlines() if line.strip())
            questions.append({"n": int(m.group(1)), "page": page, "figure": f"figures/{exam_id}/p{page}.png",
                              "raw": body})
    draft = {"id": exam_id, "source": str(pdf.relative_to(ROOT)), "questions": questions}
    out = ROOT / "data" / "exams" / f"{exam_id}.draft.yaml"
    out.write_text(yaml.safe_dump(draft, allow_unicode=True, sort_keys=False, width=110), encoding="utf-8")
    print(f"{len(questions)} questions -> {out.relative_to(ROOT)}; images in {fig_dir.relative_to(ROOT)}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
