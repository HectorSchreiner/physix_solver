"""Write a small exam PDF with invented questions, for tests and ui_check (no DTU material).

    python scripts/fake_exam.py /tmp/fake_exam.pdf [--questions 6] [--empty]
"""

from __future__ import annotations

import argparse
from pathlib import Path

QUESTIONS = [
    ("Et gasblus afgiver effekten 1,5 kW til en gryde med 2,0 kg vand ved 20 °C.",
     "Hvor lang tid tager det at varme vandet op til 100 °C?",
     ["1,9 min", "3,7 min", "4,5 min", "5,6 min", "7,4 min", "8,9 min", "11,2 min", "14,9 min", "22,3 min"]),
    ("En stålskinne er 10,0 m lang ved 5 °C.", "Hvor meget længere er den ved 40 °C?",
     ["1,2 mm", "2,4 mm", "4,2 mm", "6,0 mm", "8,4 mm"]),
    ("En rude på 1,2 m² er 4,0 mm tyk. Indenfor er der 21 °C og udenfor 2 °C.",
     "Hvor stor er varmestrømmen gennem ruden?",
     ["0,8 kW", "1,6 kW", "4,7 kW", "9,4 kW", "19 kW", "38 kW"]),
]


def _esc(s: str) -> bytes:
    return s.encode("cp1252").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def _page(lines: list[tuple[float, float, str]], box: tuple[float, float, float, float] | None = None) -> bytes:
    out = b""
    for x, y, text in lines:
        out += b"BT /F1 11 Tf %.1f %.1f Td (" % (x, y) + _esc(text) + b") Tj ET\n"
    if box:
        out += b"%.1f %.1f %.1f %.1f re S\n" % box
    return out


def make_pdf(path: Path, n: int = 6, empty: bool = False) -> Path:
    pages: list[bytes] = []
    total = n + 1
    cover = [(57, 780, "Danmarks Tekniske Universitet"), (57, 760, "Skriftlig eksamen, mandag den 22. december, 2025"),
             (57, 740, "Kursus nr. 10060 (opdigtet prøvesæt)"), (230, 40, f"Side 1 af {total}")]
    pages.append(_page(cover))
    for k in range(1, n + 1):
        lead, ask, opts = QUESTIONS[(k - 1) % len(QUESTIONS)]
        head = f"Notat {k}." if empty else f"Spørgsmål/Question {k}. SINGLE ANSWER"
        lines = [(57, 760, head), (57, 736, lead), (57, 720, ask)]
        y = 690
        for i, o in enumerate(opts):
            lines.append((75, y, f"{chr(65 + i)}) {o}"))
            y -= 18
        lines.append((230, 40, f"Side {k + 1} af {total}"))
        pages.append(_page(lines, box=(380, 600, 140, 90)))

    objs: list[bytes] = [b"<< /Type /Catalog /Pages 2 0 R >>", b"",
                         b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"]
    kids = []
    for content in pages:
        objs.append(b"<< /Length %d >>\nstream\n" % len(content) + content + b"endstream")
        cid = len(objs)
        objs.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents %d 0 R >>" % cid)
        kids.append(len(objs))
    objs[1] = b"<< /Type /Pages /Kids [" + b" ".join(b"%d 0 R" % k for k in kids) + b"] /Count %d >>" % len(kids)
    body, offsets = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offsets.append(len(body))
        body += b"%d 0 obj\n" % i + o + b"\nendobj\n"
    xref = len(body)
    body += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    body += b"".join(b"%010d 00000 n \n" % off for off in offsets)
    body += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
    path.write_bytes(body)
    return path


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("out", type=Path)
    ap.add_argument("--questions", type=int, default=6)
    ap.add_argument("--empty", action="store_true", help="no question headings (tests the error state)")
    a = ap.parse_args()
    print(make_pdf(a.out, a.questions, a.empty))
