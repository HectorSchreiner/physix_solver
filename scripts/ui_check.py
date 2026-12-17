"""Drive the real UI like a student would and check every small interaction.

    uv run physix --port 8765 &                 # the app must be running (with a fresh `npm run build`)
    uv run python scripts/ui_check.py           # all scenarios
    uv run python scripts/ui_check.py --only søg,opgave --headed --out /tmp/ui

Uses Playwright with the system Chromium (no browser download). Each check prints PASS/FAIL;
a failing check saves a screenshot to --out. Exit code 1 if anything failed.
Add a scenario here for every new interactive feature (see .claude/skills/ui-check/SKILL.md).
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import Page, expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fake_exam import make_pdf  # noqa: E402  (invented exam PDF – no DTU material)

TIMEOUT = 4000  # ms per expectation


class Run:
    def __init__(self, page: Page, out: Path):
        self.page, self.out = page, out
        self.results: list[tuple[str, str, bool, str]] = []
        self.scenario = ""

    def check(self, name: str, fn) -> None:
        """fn() raises (AssertionError / timeout) on failure."""
        try:
            fn()
            ok, detail = True, ""
        except Exception as exc:  # noqa: BLE001 - every failure is reported, the run continues
            ok, detail = False, str(exc).splitlines()[0][:160]
            shot = self.out / f"{len(self.results):02d}-{re.sub(r'[^a-z0-9]+', '-', name.lower())[:40]}.png"
            try:
                self.page.screenshot(path=str(shot), full_page=True)
                detail += f"  [{shot}]"
            except Exception:  # noqa: BLE001
                pass
        self.results.append((self.scenario, name, ok, detail))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}" + (f"\n        {detail}" if detail else ""))


def has_exercises(page: Page, base: str) -> bool:
    """Exam exercises are local (copyright) – contributors without them skip those checks."""
    return bool(page.request.get(f"{base}/api/topics/heat").json().get("exercises"))


def go(page: Page, base: str, path: str) -> None:
    page.goto(base + path)
    page.wait_for_load_state("networkidle")


def topic_search(page: Page):
    """Open 'Emner' in the top bar and return its search field (the search that was on the home page)."""
    page.locator(".toolbar .topic-menu > .tb-btn").click()
    box = page.get_by_label("Søg i formler og emner")
    box.wait_for(timeout=TIMEOUT)
    return box


# ---------------------------------------------------------------------------------------- scenarios

def scenario_search(r: Run, base: str) -> None:
    p = r.page
    go(p, base, "/")
    r.check("startsiden er Fil › Start (ingen gammel forside)", lambda: (
        expect(p.locator(".fm .fm-rail-item[aria-current=page]")).to_have_text("Start", timeout=TIMEOUT),
        expect(p.locator(".welcome")).to_have_count(0, timeout=TIMEOUT)))
    go(p, base, "/emne/heat")
    box = topic_search(p)
    r.check("Emner-dropdown viser emnerne og giver søgefeltet fokus", lambda: (
        expect(box).to_be_focused(timeout=TIMEOUT),
        expect(p.locator(".topic-menu-row").first).to_contain_text("Temperatur og varme", timeout=TIMEOUT)))
    box.fill("kalormtri")
    r.check("stavefejl 'kalormtri' finder Kalorimetri øverst",
            lambda: expect(p.locator(".search-row").first).to_contain_text("Kalorimetri", timeout=TIMEOUT))
    box.fill("varmestraling")
    p.locator(".search-row").first.wait_for(timeout=TIMEOUT)
    box.press("Enter")
    r.check("Enter åbner det øverste resultat (Varmestråling)",
            lambda: expect(p).to_have_url(re.compile(r"/emne/heat/radiation$"), timeout=TIMEOUT))
    go(p, base, "/emne/heat")
    box = topic_search(p)
    box.fill("udvid")
    p.locator(".search-row").nth(1).wait_for(timeout=TIMEOUT)
    second = p.locator(".search-row").nth(1).locator(".search-title").inner_text()
    box.press("ArrowDown")
    box.press("Enter")
    r.check("↓ + Enter åbner det andet resultat",
            lambda: expect(p.locator(".tab--active")).to_contain_text(second, timeout=TIMEOUT))
    go(p, base, "/emne/heat")
    box = topic_search(p)
    box.fill("xyz")
    r.check("ingen træf giver en forklarende besked", lambda: expect(p.locator(".search-empty")).to_be_visible(timeout=TIMEOUT))
    box.press("Escape")
    r.check("Escape tømmer søgefeltet", lambda: expect(box).to_have_value("", timeout=TIMEOUT))
    box.press("Escape")
    r.check("Escape igen lukker Emner", lambda: expect(box).to_have_count(0, timeout=TIMEOUT))
    p.keyboard.press("Shift")
    p.keyboard.press("Shift")
    r.check("Shift to gange åbner Emner med fokus i søgningen", lambda: expect(p.get_by_label("Søg i formler og emner")).to_be_focused(timeout=TIMEOUT))
    p.locator(".topic-menu-row").first.click()
    r.check("klik på et emne i Emner åbner emnesiden", lambda: expect(p).to_have_url(re.compile(r"/emne/heat"), timeout=TIMEOUT))
    r.check("…og Emner viser det åbne emne", lambda: expect(p.locator(".toolbar .topic-menu > .tb-btn")).to_contain_text("Temperatur og varme", timeout=TIMEOUT))


def scenario_tree(r: Run, base: str) -> None:
    p = r.page
    go(p, base, "/emne/heat/kelvin")
    tree = p.get_by_role("listbox", name="Formler og opgaver")
    tree.focus()
    tree.press("ArrowDown")
    r.check("↓ i formellisten går til næste formel",
            lambda: expect(p).to_have_url(re.compile(r"/emne/heat/zeroth_law$"), timeout=TIMEOUT))
    tree.press("ArrowUp")
    r.check("↑ går tilbage", lambda: expect(p).to_have_url(re.compile(r"/emne/heat/kelvin$"), timeout=TIMEOUT))
    if has_exercises(p, base):
        r.check("eksamensopgaverne står under formlerne",
                lambda: expect(p.locator(".tree-group--exercises .tree-row")).not_to_have_count(0, timeout=TIMEOUT))


def scenario_example(r: Run, base: str) -> None:
    p = r.page
    go(p, base, "/emne/heat/linear_expansion")
    answer = p.locator(".example-answer")
    r.check("eksemplet regner med standardtallene (4,2 mm)", lambda: expect(answer).to_contain_text("4,2", timeout=TIMEOUT))
    length = p.locator(".inline-value").first
    length.fill("20 m")
    r.check("ret længden i teksten → svaret regnes om (8,4 mm)", lambda: expect(answer).to_contain_text("8,4", timeout=TIMEOUT))
    length.press("Enter")
    r.check("Enter i et tal i teksten afslutter redigeringen", lambda: expect(length).not_to_be_focused(timeout=TIMEOUT))
    pick = p.locator(".choice-btn").first
    pick.click()
    r.check("klik på materialet åbner en dropdown", lambda: expect(p.locator(".choice-menu")).to_be_visible(timeout=TIMEOUT))
    pick.press("ArrowDown")
    pick.press("Enter")
    r.check("↓ + Enter vælger næste materiale (aluminium)", lambda: expect(pick).to_contain_text("aluminium", timeout=TIMEOUT))
    r.check("…og svaret følger med (17,5 mm)", lambda: expect(answer).to_contain_text("17,5", timeout=TIMEOUT))
    pick.click()
    pick.press("Escape")
    r.check("Escape lukker dropdownen", lambda: expect(p.locator(".choice-menu")).to_have_count(0, timeout=TIMEOUT))
    length.fill("ti meter")
    r.check("ulæseligt tal giver en dansk fejlbesked", lambda: expect(p.locator(".example-error")).to_contain_text("Kunne ikke læse", timeout=TIMEOUT))
    length.fill("10 m")
    r.check("fejlen forsvinder, når tallet rettes", lambda: expect(p.locator(".example-error")).to_have_count(0, timeout=TIMEOUT))


_TEMP_SETS: list[str] = []  # exam sets made for the solver checks, deleted at the end


def open_solver(p: Page, base: str, topic_title: str):
    """The task solver lives in an exam set: a blank set, its page tied to one topic, and the solver panel."""
    set_id = p.request.post(f"{base}/api/examsets/blank", data={"title": "UI-test solver"}).json()["id"]
    _TEMP_SETS.append(set_id)
    go(p, base, f"/saet/{set_id}")
    p.get_by_role("button", name="+ Tilføj emne").click()
    p.get_by_label("Søg emne").fill(topic_title)
    p.get_by_label("Søg emne").press("Enter")
    p.locator(".topic-chip", has_text=topic_title).wait_for(timeout=TIMEOUT)
    panel = p.get_by_role("complementary", name="Opgave-solver")
    if not panel.count():
        p.get_by_role("button", name="Opgave-solver", exact=True).click()
    panel.locator(".symbol-field input").wait_for(timeout=TIMEOUT)
    return panel.locator(".symbol-field input")


def _solver(p: Page, base: str):
    return open_solver(p, base, "Temperatur og varme")


def scenario_solver(r: Run, base: str) -> None:
    p = r.page
    sym = _solver(p, base)
    rows = p.locator(".task-row")
    sym.fill("1,5 kW")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    sym.press("Enter")
    r.check("'1,5 kW' + Enter tilføjer P med værdien", lambda: (
        expect(rows).to_have_count(1, timeout=TIMEOUT),
        expect(rows.nth(0).locator("input")).to_have_value("1,5 kW", timeout=TIMEOUT)))
    sym.fill("m")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    sym.press("Enter")
    mass = rows.nth(1).locator("input")
    r.check("symbol 'm' + Enter tilføjer masse og flytter fokus til tallet", lambda: expect(mass).to_be_focused(timeout=TIMEOUT))
    mass.fill("2,3")
    r.check("et tal uden enhed viser feltets enhed (kg)", lambda: expect(rows.nth(1).locator(".unit-tag")).to_have_text("kg", timeout=TIMEOUT))
    for typed in ("\\delta", "delta", "T"):
        sym.fill(typed)
        r.check(f"'{typed}' finder ΔT i listen", lambda: expect(p.locator(".symbol-menu .choice-item", has_text="Temperaturændring").first).to_be_visible(timeout=TIMEOUT))
    sym.fill("")
    sym.fill("dT = 85 °C")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    sym.press("Enter")
    r.check("'dT = 85 °C' + Enter tilføjer ΔT med værdien", lambda: expect(rows.nth(2).locator("input")).to_have_value("85 °C", timeout=TIMEOUT))
    sym.fill("c")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    sym.press("Enter")
    cval = rows.nth(3).locator("input")
    cval.fill("4190")
    cval.press("Enter")
    r.check("Enter i et værdifelt kører 'Find svar' (tid fundet)",
            lambda: expect(p.locator(".task-derived")).to_contain_text(re.compile("tid", re.I), timeout=TIMEOUT))
    n = rows.count()
    sym.click()
    sym.press("Enter")
    r.check("Enter i det tomme symbolfelt kører solveren uden at tilføje en række", lambda: (
        expect(rows).to_have_count(n, timeout=TIMEOUT), expect(p.locator(".task-derived")).to_be_visible(timeout=TIMEOUT)))
    sym.fill("xyz")
    r.check("ukendt symbol giver en besked", lambda: expect(p.locator(".symbol-none")).to_be_visible(timeout=TIMEOUT))
    sym.press("Enter")
    r.check("…og Enter tilføjer ikke noget", lambda: expect(rows).to_have_count(n, timeout=TIMEOUT))
    sym.fill("")
    cval.focus()
    r.check("symbollisten lukker, når fokus går til et andet felt",
            lambda: expect(p.locator(".symbol-menu")).to_have_count(0, timeout=TIMEOUT))
    sym.fill("")
    cval.fill("4186 kJ(kg*K)")
    cval.press("Enter")
    r.check("urealistisk enhed (4186 kJ/(kg·K)) giver en advarsel", lambda: expect(p.locator(".task-warnings")).to_contain_text("urealistisk", timeout=TIMEOUT))
    r.check("…og feltet bliver markeret", lambda: expect(rows.nth(3)).to_have_class(re.compile("task-row--warn"), timeout=TIMEOUT))

    p.get_by_role("button", name="Nulstil").click()
    r.check("'Nulstil' rydder størrelser og resultat", lambda: (
        expect(rows).to_have_count(0, timeout=TIMEOUT), expect(p.locator(".task-out")).to_have_count(0, timeout=TIMEOUT)))
    r.check("…og sætter fokus i symbolfeltet", lambda: expect(sym).to_be_focused(timeout=TIMEOUT))
    r.check("'Nulstil' er slået fra, når der ikke er noget at nulstille",
            lambda: expect(p.get_by_role("button", name="Nulstil")).to_be_disabled(timeout=TIMEOUT))

    # hint with a one-click typical value
    sym = _solver(p, base)
    for entry in ["2,3 L", "c = 4190", "dT = 85 °C"]:
        sym.fill(entry)
        p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
        sym.press("Enter")
    p.get_by_role("button", name="Find svar").click()
    chip = p.locator(".task-quick .chip", has_text="vand")
    r.check("hint foreslår massefylden med en knap (vand)", lambda: expect(chip).to_be_visible(timeout=TIMEOUT))
    chip.click()
    r.check("klik på 'vand' tilføjer ρ og løser igen (masse fundet)",
            lambda: expect(p.locator(".task-derived")).to_contain_text(re.compile("masse", re.I), timeout=TIMEOUT))
    r.check("store tal vises på dansk med ·10ⁿ (ikke 8.191e5)",
            lambda: expect(p.locator(".task-derived")).not_to_contain_text(re.compile(r"\de\d"), timeout=TIMEOUT))


def scenario_exercise(r: Run, base: str) -> None:
    p = r.page
    if not has_exercises(p, base):
        print("  SKIP  ingen lokale eksamensopgaver (backend/physix/content/topics/local/) – se CONTRIBUTING.md")
        return
    go(p, base, "/")
    p.evaluate("localStorage.removeItem('physix.solved')")
    go(p, base, "/emne/heat/opgave/gryde")
    opts = p.locator(".option")
    p.keyboard.press("a")
    r.check("tasten 'a' vælger svar A", lambda: expect(opts.nth(0)).to_have_attribute("aria-checked", "true", timeout=TIMEOUT))
    p.keyboard.press("Enter")
    r.check("Enter tjekker – forkert svar markeres", lambda: expect(p.locator(".check-bad")).to_contain_text("Forkert", timeout=TIMEOUT))
    r.check("det rigtige svar afsløres ikke ved forkert svar", lambda: expect(p.locator(".option--right")).to_have_count(0, timeout=TIMEOUT))
    opts.nth(1).click()
    r.check("nyt valg nulstiller rettelsen", lambda: expect(p.locator(".check-bad")).to_have_count(0, timeout=TIMEOUT))
    p.keyboard.press("Enter")
    r.check("Enter efter klik på et svar tjekker (B er rigtigt)", lambda: expect(p.locator(".check-ok")).to_contain_text("Rigtigt", timeout=TIMEOUT))
    r.check("løsningen vises når svaret er rigtigt", lambda: expect(p.locator(".exercise-solution")).to_be_visible(timeout=TIMEOUT))
    r.check("opgaven får ✓ i listen", lambda: expect(p.locator('[data-key="e-gryde"] .tree-row-done')).to_be_visible(timeout=TIMEOUT))
    go(p, base, "/emne/heat/opgave/fryser")
    p.get_by_role("button", name="Vis svar").click()
    r.check("'Vis svar' markerer det rigtige svar og viser løsningen", lambda: (
        expect(p.locator(".option--right")).to_have_count(1, timeout=TIMEOUT),
        expect(p.locator(".exercise-solution")).to_be_visible(timeout=TIMEOUT)))


def scenario_freezer(r: Run, base: str) -> None:
    """The freezer task exactly as a student types it: '20 C', 'K_R', the compressor's 150 W."""
    p = r.page
    sym = _solver(p, base)
    rows = p.locator(".task-row")

    def add(text: str, pick_label: str | None = None) -> None:
        sym.fill(text)
        p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
        if pick_label:
            p.locator(".symbol-menu .choice-item", has_text=pick_label).first.click()
        else:
            sym.press("Enter")

    add("1 L")
    add("rho = 1000 kg/m³")
    add("c = 4186")
    add("L_f = 334 kJ/kg")
    add("20 C", "Starttemperatur")
    r.check("'20 C' foreslår temperaturer og bliver til en starttemperatur",
            lambda: expect(rows.last.locator(".task-sym")).to_contain_text("start", timeout=TIMEOUT))
    add("0 C", "Sluttemperatur")
    sym.fill("K_R")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    r.check("'K_R' finder ydelsesfaktoren", lambda: expect(p.locator(".symbol-menu .choice-item").first).to_contain_text("Ydelsesfaktor", timeout=TIMEOUT))
    sym.press("Enter")
    rows.last.locator("input").fill("2,5")
    add("150 W", "Elektrisk effekt")
    p.get_by_role("button", name="Find svar").click()
    derived = p.locator(".task-derived")
    r.check("solveren lægger afkøling og frysning sammen (Q ≈ 4,177·10⁵ J)",
            lambda: expect(derived).to_contain_text("4,177·10⁵", timeout=TIMEOUT))
    r.check("og finder tiden via K_R og P_el (1114 s = 18,6 min)", lambda: expect(derived).to_contain_text("1114", timeout=TIMEOUT))
    r.check("ingen negative størrelser (ΔT, Q, t er positive)",
            lambda: expect(derived.locator(".task-value", has_text=re.compile(r"^-"))).to_have_count(0, timeout=TIMEOUT))

    # the classic trap: the 150 W entered as heat flow P
    sym = _solver(p, base)
    add("K_R = 2,5")
    add("150 W", "Varmestrøm")
    p.get_by_role("button", name="Find svar").click()
    r.check("K_R + varmestrøm P giver en advarsel om elektrisk effekt",
            lambda: expect(p.locator(".task-warnings")).to_contain_text("elektriske effekt", timeout=TIMEOUT))


def scenario_examset(r: Run, base: str) -> None:
    """Open an (invented) exam PDF, cut questions out, answer, link solver work and drafts, reload, renumber, delete."""
    p = r.page
    tmp = Path(tempfile.mkdtemp(prefix="ui-exam-"))
    pdf = make_pdf(tmp / "proevesaet.pdf", 3)
    for s in p.request.get(f"{base}/api/examsets").json():  # left over from an earlier run
        if s["filename"] == "proevesaet.pdf":
            p.request.delete(f"{base}/api/examsets/{s['id']}")

    go(p, base, "/")
    p.set_input_files('[data-testid="exam-file"]', str(pdf))
    r.check("PDF'en åbner med det samme i en PDF-fane (ingen analyse)",
            lambda: expect(p.locator(".tab--active")).to_contain_text("proevesaet", timeout=TIMEOUT))
    r.check("alle sider vises", lambda: expect(p.locator(".pdf-page img")).to_have_count(4, timeout=TIMEOUT))
    r.check("listen forklarer, hvordan man klipper en opgave ud",
            lambda: expect(p.locator(".tree-empty")).to_contain_text("Klip opgave ud", timeout=TIMEOUT))
    set_id = p.url.rsplit("/", 1)[-1]

    def drag(page_index: int, x0: float, y0: float, x1: float, y1: float) -> None:
        page_el = p.locator(".pdf-page").nth(page_index)
        page_el.evaluate("el => el.scrollIntoView({block: 'start'})")  # the top of the page must be on screen
        p.wait_for_timeout(100)
        bb = page_el.bounding_box()
        p.mouse.move(bb["x"] + x0 * bb["width"], bb["y"] + y0 * bb["height"])
        p.mouse.down()
        p.mouse.move(bb["x"] + x1 * bb["width"], bb["y"] + y1 * bb["height"], steps=6)
        p.mouse.up()

    def a4(el) -> None:
        w, h = el.evaluate("e => [e.offsetWidth, e.offsetHeight]")
        assert w > 300 and abs(h / w - 1.414) < 0.02, f"{w}×{h} er ikke A4"
    r.check("siderne fylder fra starten (A4), også før billedet er hentet", lambda: a4(p.locator(".pdf-page").nth(3)))
    p.locator(".pdf-toolbar").click(position={"x": 400, "y": 18})
    p.keyboard.press("k")
    snip = p.locator(".pdf-toolbar").get_by_role("button", name=re.compile("Klip opgave"))
    r.check("tasten K slår klippeværktøjet til", lambda: expect(snip).to_have_attribute("aria-pressed", "true", timeout=TIMEOUT))
    drag(1, 0.08, 0.08, 0.92, 0.45)
    pop = p.get_by_role("dialog", name="Gem opgave")
    r.check("en ramme på siden åbner 'Gem opgave' med næste nummer (1)",
            lambda: expect(pop.get_by_label("Nummer")).to_have_value("1", timeout=TIMEOUT))
    pop.get_by_label("Titel (valgfri)").fill("Gasblus")
    pop.get_by_label("Titel (valgfri)").press("Enter")
    r.check("Enter gemmer og åbner opgaven i en fane", lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 1", timeout=TIMEOUT))
    r.check("opgaven viser udsnittet fra PDF'en", lambda: expect(p.locator(".qview-figure img")).to_be_visible(timeout=TIMEOUT))
    r.check("opgaven står i listen med titlen", lambda: expect(p.locator(".tree-row--q", has_text="Gasblus")).to_be_visible(timeout=TIMEOUT))

    p.get_by_role("button", name="Vis i PDF").click()
    r.check("'Vis i PDF' viser en nummereret ramme på siden", lambda: expect(p.locator(".pdf-frame-label", has_text="Opgave 1")).to_be_visible(timeout=TIMEOUT))
    p.keyboard.press("k")
    drag(2, 0.1, 0.1, 0.9, 0.4)
    p.keyboard.press("Escape")
    r.check("Escape annullerer en ramme uden at gemme", lambda: expect(p.locator(".pdf-frame")).to_have_count(1, timeout=TIMEOUT))
    p.keyboard.press("Escape")
    r.check("Escape igen slår klippeværktøjet fra", lambda: expect(snip).to_have_attribute("aria-pressed", "false", timeout=TIMEOUT))
    p.locator(".pdf-frame").first.click()
    r.check("klik på rammen åbner opgaven", lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 1", timeout=TIMEOUT))

    p.locator(".page-scroll").click(position={"x": 5, "y": 5})
    p.keyboard.press("e")
    r.check("tasten E vælger svar E", lambda: expect(p.locator(".letter", has_text="E")).to_have_attribute("aria-checked", "true", timeout=TIMEOUT))
    r.check("listen viser kun besvaret (E), ikke rigtigt/forkert",
            lambda: expect(p.locator(".tree-row--q .q-status--done").first).to_have_text("E", timeout=TIMEOUT))
    r.check("svarbaren har ingen facit", lambda: expect(p.get_by_label("Facit")).to_have_count(0, timeout=TIMEOUT))
    text = p.get_by_label("Sidens tekst").first
    text.fill("Q = mcΔT, så t = Q/P")
    text.press("End")
    text.press("Enter")
    p.keyboard.type("/sol")
    r.check("'/' i siden åbner menuen 'Indsæt i siden'",
            lambda: expect(p.get_by_role("listbox", name="Indsæt i siden")).to_contain_text("Opgave-solver", timeout=TIMEOUT))
    p.keyboard.press("Enter")
    page_solver = p.locator(".embed--solver")
    r.check("Enter sætter solveren ind på siden", lambda: expect(page_solver).to_contain_text("gemmes på Opgave 1", timeout=TIMEOUT))
    r.check("…uden '/sol' i teksten", lambda: expect(p.locator(".tblock").first).not_to_contain_text("/sol", timeout=TIMEOUT))
    sym = page_solver.locator(".symbol-field input")
    r.check("…og fokus står i solverens felt", lambda: expect(sym).to_be_focused(timeout=TIMEOUT))
    sym.fill("1,5 kW")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    sym.press("Enter")
    sym.fill("Q = 836 kJ")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    sym.press("Enter")
    page_solver.get_by_role("button", name="Find svar").click()
    r.check("solveren på siden regner (tid fundet)",
            lambda: expect(page_solver.locator(".task-derived")).to_contain_text(re.compile("tid", re.I), timeout=TIMEOUT))
    r.check("siden har et ƒ-ikon i listen", lambda: expect(p.locator(".tree-row--q", has_text="Gasblus").locator(".q-tool")).to_be_visible(timeout=TIMEOUT))

    r.check("fanelinjen har ingen '+'-knap", lambda: expect(p.locator(".tab-add")).to_have_count(0, timeout=TIMEOUT))
    p.get_by_role("button", name="Ny side (opgave)").click()
    r.check("'+' ved Opgaver laver en ny side (Opgave 2)", lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 2", timeout=TIMEOUT))
    p.get_by_role("button", name="Flere handlinger for siden").click()
    r.check("…og sidens menu tilbyder at klippe den ud", lambda: expect(p.get_by_role("menuitem", name="Klip ud i PDF'en")).to_be_visible(timeout=TIMEOUT))
    p.keyboard.press("Escape")
    p.keyboard.press("Alt+Shift+N")
    r.check("Alt+Shift+N laver en kladde knyttet til opgaven",
            lambda: expect(p.get_by_label("Knyt til opgave")).to_have_value("2", timeout=TIMEOUT))
    p.get_by_label("Sidens tekst").first.fill("Mangler massen")

    p.wait_for_timeout(1500)  # a negative check: nothing may save by itself in this time
    r.check("intet gemmes af sig selv ('Gem' er aktiv)",
            lambda: expect(p.locator(".toolbar").get_by_role("button", name=re.compile("^Gem"))).to_be_enabled(timeout=TIMEOUT))
    p.locator(".toolbar").get_by_role("button", name=re.compile("^Gem")).click()
    r.check("'Gem' gemmer arbejdet ('Gem' bliver grå)",
            lambda: expect(p.locator(".toolbar").get_by_role("button", name=re.compile("^Gem"))).to_be_disabled(timeout=6000))
    r.check("…og 'Gem' er grå, til der er noget nyt at gemme",
            lambda: expect(p.locator(".toolbar").get_by_role("button", name=re.compile("^Gem"))).to_be_disabled(timeout=TIMEOUT))
    p.reload()
    p.wait_for_load_state("networkidle")
    r.check("efter genindlæsning er fanerne der igen",
            lambda: expect(p.locator(".tab")).to_contain_text(["proevesaet", "Opgave 1", "Opgave 2", "Kladde 1"], timeout=TIMEOUT))
    p.locator(".tab", has_text="Opgave 1").click()
    r.check("…og svar, tekst og solver-udregning er gemt", lambda: (
        expect(p.locator(".letter", has_text="E")).to_have_attribute("aria-checked", "true", timeout=TIMEOUT),
        expect(p.locator(".tblock").first).to_contain_text("Q = mcΔT, så t = Q/P", timeout=TIMEOUT),
        expect(p.locator(".embed--solver .task-row input").first).to_have_value("1,5 kW", timeout=TIMEOUT),
        expect(p.locator(".embed--solver .task-derived")).to_contain_text(re.compile("tid", re.I), timeout=TIMEOUT)))

    p.locator(".tab", has_text="Opgave 2").click()
    p.locator(".tab--active .tab-label").dblclick()
    num = p.get_by_label("Spørgsmålsnummer")
    num.fill("5")
    num.press("Enter")
    r.check("opgavenummeret kan rettes (2 → 5) og kladden følger med", lambda: (
        expect(p.locator(".tab--active")).to_contain_text("Opgave 5", timeout=TIMEOUT),
        expect(p.locator(".tree-row--q", has_text="Kladde 1").locator(".q-linked")).to_have_text("5", timeout=TIMEOUT)))
    p.get_by_role("button", name="Flere handlinger for siden").click()
    p.get_by_role("menuitem", name="Slet opgave …").click()
    p.get_by_role("button", name="Slet opgave", exact=True).click()
    r.check("en opgave kan slettes (efter bekræftelse)",
            lambda: expect(p.locator(".tree-row--q", has_text=re.compile(r"^\s*5"))).to_have_count(0, timeout=TIMEOUT))
    r.check("kladden beholdes, men er ikke længere knyttet",
            lambda: expect(p.locator(".tree-row--q", has_text="Kladde 1").locator(".q-linked")).to_have_count(0, timeout=TIMEOUT))
    p.request.delete(f"{base}/api/examsets/{set_id}")


def scenario_paper(r: Run, base: str) -> None:
    """An exam on paper: own pages, numbers by double-click, question text, screenshot, attached solver, reload."""
    p = r.page
    go(p, base, "/")
    r.check("på startsiden er Info og Luk grå (intet sæt åbent)", lambda: (
        expect(p.locator(".fm-rail-item", has_text="Luk")).to_be_disabled(timeout=TIMEOUT),
        expect(p.locator(".fm-rail-item", has_text="Info")).to_be_disabled(timeout=TIMEOUT)))
    r.check("forsiden viser 'Ny' som Tom eksamen og Åbn PDF", lambda: (
        expect(p.locator(".fm-tile", has_text="Tom eksamen")).to_be_visible(timeout=TIMEOUT),
        expect(p.locator(".fm-tile", has_text="Åbn PDF")).to_be_visible(timeout=TIMEOUT)))
    p.locator(".fm-tile", has_text="Tom eksamen").click()
    r.check("'Tom eksamen' åbner en tom side: Opgave 1",
            lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 1", timeout=TIMEOUT))
    r.check("…uden PDF-fane", lambda: expect(p.locator(".tab", has_text=".pdf")).to_have_count(0, timeout=TIMEOUT))
    set_id = p.url.rsplit("/", 1)[-1]

    p.locator(".tab--active .tab-label").dblclick()
    num = p.get_by_label("Spørgsmålsnummer")
    r.check("dobbeltklik på fanens navn giver et felt til nummeret", lambda: expect(num).to_be_focused(timeout=TIMEOUT))
    num.fill("7")
    num.press("Enter")
    r.check("Enter gemmer nummeret (Opgave 7)", lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 7", timeout=TIMEOUT))
    p.locator(".tab--active .tab-label").dblclick()
    p.get_by_label("Spørgsmålsnummer").fill("9")
    p.get_by_label("Spørgsmålsnummer").press("Escape")
    r.check("Escape fortryder", lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 7", timeout=TIMEOUT))

    q = p.get_by_label("Sidens tekst").first
    r.check("en tom side er et tomt skrivefelt", lambda: (
        expect(q).to_be_visible(timeout=TIMEOUT),
        expect(q).to_have_attribute("placeholder", re.compile("Skriv spørgsmålet her"), timeout=TIMEOUT)))
    q.fill("Et køleskab med $K_R = 2{,}5$ og P = 150 W skal fryse 1 L vand fra 20 °C. Brug $Q = mc\\Delta T$.")
    q.press("Escape")
    view = p.get_by_role("button", name="Redigér tekst").first
    r.check("Esc viser teksten formateret med KaTeX", lambda: expect(view.locator(".katex").first).to_be_visible(timeout=TIMEOUT))
    r.check("…og fokus står på den formaterede tekst", lambda: expect(view).to_be_focused(timeout=TIMEOUT))
    view.press("Enter")
    r.check("Enter redigerer teksten igen", lambda: expect(p.get_by_label("Sidens tekst").first).to_be_focused(timeout=TIMEOUT))
    p.get_by_label("Sidens tekst").first.press("Escape")
    r.check("spørgsmålet vises i listen",
            lambda: expect(p.locator(".tree-row--q", has_text="Et køleskab")).to_be_visible(timeout=TIMEOUT))

    formler = p.get_by_role("button", name="Formler", exact=True)
    if formler.get_attribute("aria-pressed") != "true":
        formler.click()
    side = p.get_by_role("complementary", name="Formler")
    r.check("uden emne vises kun '+ Tilføj emne' (intet forslag)", lambda: (
        expect(p.locator(".topic-chip--suggest")).to_have_count(0, timeout=TIMEOUT),
        expect(p.get_by_role("button", name="+ Tilføj emne")).to_be_visible(timeout=TIMEOUT)))
    r.check("venstre panel viser ikke 'Skriv facit …'", lambda: expect(p.locator(".tree")).not_to_contain_text("Skriv facit", timeout=TIMEOUT))
    r.check("…og Formler til højre viser alle formler", lambda: expect(side).to_contain_text("Giv siden et emne", timeout=TIMEOUT))
    p.get_by_role("button", name="+ Tilføj emne").click()
    p.get_by_label("Søg emne").fill("varme")
    p.get_by_label("Søg emne").press("Enter")
    r.check("'+ Tilføj emne' + Enter tilføjer emnet som chip",
            lambda: expect(p.locator(".topic-chip", has_text="Temperatur og varme")).to_be_visible(timeout=TIMEOUT))
    r.check("Formler viser nu sidens emner", lambda: expect(side.get_by_role("button", name=re.compile("^Sidens emne"))).to_have_attribute("aria-pressed", "true", timeout=TIMEOUT))
    p.get_by_role("button", name="Fjern emnet Temperatur og varme").click()
    r.check("et emne kan fjernes igen", lambda: expect(side.get_by_role("button", name=re.compile("^Sidens emne"))).to_have_count(0, timeout=TIMEOUT))
    p.get_by_role("button", name="+ Tilføj emne").click()
    p.get_by_label("Søg emne").fill("varme")
    p.get_by_label("Søg emne").press("Enter")
    r.check("emnet kan tilføjes igen", lambda: expect(side.get_by_role("button", name=re.compile("^Sidens emne"))).to_be_visible(timeout=TIMEOUT))
    fsearch = side.get_by_label("Søg i formler")
    fsearch.fill("varmeledn")
    r.check("Formler har en søgning, der finder Varmeledning", lambda: (
        expect(side.locator(".tool-row").first).to_contain_text("Varmeledning", timeout=TIMEOUT),
        expect(side.locator(".formula-search-count")).to_contain_text("fundet", timeout=TIMEOUT)))
    fsearch.fill("zzqqxx")
    r.check("søgning uden træf forklarer det på dansk", lambda: expect(side.locator(".tool-empty")).to_contain_text("Ingen formel passer", timeout=TIMEOUT))
    fsearch.fill("kelvin")
    fsearch.press("Enter")
    r.check("Enter åbner den første formel i en fane", lambda: expect(p.locator(".tab--active")).to_contain_text("Kelvin", timeout=TIMEOUT))
    fsearch.press("Escape")
    r.check("Esc rydder søgningen", lambda: expect(fsearch).to_have_value("", timeout=TIMEOUT))
    p.locator(".tab", has_text="Opgave 7").click()
    side.locator(".tool-row").first.hover()
    side.locator(".tool-insert").first.click()
    r.check("'Indsæt' fastgør formlen øverst på siden (Kelvin og celsius)",
            lambda: expect(p.locator(".pins .pin").first).to_contain_text("Kelvin og celsius", timeout=TIMEOUT))

    shot = Path(tempfile.mkdtemp(prefix="ui-shot-")) / "skaerm.png"
    from PIL import Image
    Image.new("RGB", (320, 120), (240, 240, 240)).save(shot)
    p.set_input_files('[data-testid="page-image"]', str(shot))
    edit = p.locator(".tblock-edit").first
    r.check("'Billede' sætter et billede ind på siden", lambda: expect(edit).to_have_value(re.compile(r"!\[\]\(s[0-9a-f]{8}\.png\)"), timeout=TIMEOUT))
    p.evaluate("""async () => {
        const ta = document.querySelector('.tblock-edit');
        const name = ta.value.match(/\\((s[0-9a-f]{8}\\.png)\\)/)[1];
        const blob = await (await fetch(location.pathname.replace(/^\\/saet\\/([^/]+).*/, '/api/examsets/$1/img/') + name)).blob();
        const dt = new DataTransfer();
        dt.items.add(new File([blob], 'skaermbillede.png', { type: 'image/png' }));
        ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }""")
    r.check("Ctrl+V med et screenshot sætter det ind ved markøren",
            lambda: expect(edit).to_have_value(re.compile(r"(!\[\]\(s[0-9a-f]{8}\.png\)\s*){2}"), timeout=TIMEOUT))
    edit.press("Escape")
    r.check("Esc viser billederne på siden", lambda: expect(p.locator(".tblock-view img")).to_have_count(2, timeout=TIMEOUT))

    p.locator(".tblock").first.click()
    p.keyboard.press("Control+End")
    p.keyboard.press("Enter")
    p.keyboard.type("/sol")
    p.get_by_role("listbox", name="Indsæt i siden").wait_for(timeout=TIMEOUT)
    p.keyboard.press("Enter")
    solver = p.locator(".embed--solver")
    sym = solver.locator(".symbol-field input")
    for entry, pick in [("K_R = 2,5", None), ("150 W", "Elektrisk effekt"), ("1 L", None), ("rho = 1000 kg/m³", None),
                        ("c = 4186", None), ("L_f = 334 kJ/kg", None), ("20 C", "Starttemperatur"), ("0 C", "Sluttemperatur")]:
        sym.fill(entry)
        p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
        if pick:
            p.locator(".symbol-menu .choice-item", has_text=pick).first.click()
        else:
            sym.press("Enter")
    solver.get_by_role("button", name="Find svar").click()
    r.check("solveren på siden løser fryseropgaven (1114 s)", lambda: expect(solver.locator(".task-derived")).to_contain_text("1114", timeout=TIMEOUT))

    p.get_by_role("button", name="Ny side (opgave)").click()
    r.check("'+' ved Opgaver laver næste side (Opgave 8)", lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 8", timeout=TIMEOUT))
    r.check("den nye side har ingen værktøjer", lambda: expect(p.locator(".page .embed")).to_have_count(0, timeout=TIMEOUT))
    row8 = p.locator(".tree-row--q", has_text=re.compile(r"^\s*8"))
    row8.get_by_role("button", name=re.compile("^Flere handlinger")).click()
    r.check("⋯ på en opgave viser Omdøb og Slet opgave", lambda: (
        expect(p.get_by_role("menuitem", name=re.compile("^Omdøb"))).to_be_visible(timeout=TIMEOUT),
        expect(p.get_by_role("menuitem", name=re.compile("^Slet opgave"))).to_be_visible(timeout=TIMEOUT)))
    p.get_by_role("menuitem", name=re.compile("^Omdøb")).click()
    p.get_by_label("Nyt navn").fill("Ekstra side")
    p.get_by_label("Nyt navn").press("Enter")
    r.check("Omdøb … + Enter giver opgaven en titel", lambda: expect(row8).to_contain_text("Ekstra side", timeout=TIMEOUT))
    row8.click(button="right")
    p.get_by_role("menuitem", name=re.compile("^Slet opgave")).click()
    dlg = p.get_by_role("alertdialog")
    r.check("Slet opgave beder om bekræftelse", lambda: expect(dlg).to_contain_text("Slet opgave 8?", timeout=TIMEOUT))
    dlg.get_by_role("button", name="Annuller").click()
    r.check("Annuller beholder opgaven", lambda: expect(row8).to_have_count(1, timeout=TIMEOUT))
    p.locator(".tree").focus()
    p.keyboard.press("Delete")
    dlg.get_by_role("button", name="Slet", exact=True).click()
    r.check("Delete-tasten + Slet fjerner opgaven fra listen", lambda: expect(row8).to_have_count(0, timeout=TIMEOUT))
    toggle = p.locator(".tree-group-toggle", has_text="Opgaver")
    toggle.click()
    r.check("klik på Opgaver klapper gruppen sammen", lambda: (
        expect(toggle).to_have_attribute("aria-expanded", "false", timeout=TIMEOUT),
        expect(p.locator(".tree-row--q", has_text="Et køleskab")).to_have_count(0, timeout=TIMEOUT)))
    toggle.click()
    r.check("…og ud igen", lambda: expect(p.locator(".tree-row--q", has_text="Et køleskab")).to_be_visible(timeout=TIMEOUT))

    p.keyboard.press("Control+s")
    r.check("Ctrl+S gemmer alt", lambda: expect(p.locator(".toolbar").get_by_role("button", name=re.compile("^Gem"))).to_be_disabled(timeout=6000))
    p.reload()
    p.wait_for_load_state("networkidle")
    p.locator(".tab", has_text="Opgave 7").click()
    r.check("efter genindlæsning: tekst, emne, billeder og solver er gemt på Opgave 7", lambda: (
        expect(p.locator(".tblock").first).to_contain_text("Et køleskab", timeout=TIMEOUT),
        expect(p.locator(".topic-chip", has_text="Temperatur og varme")).to_be_visible(timeout=TIMEOUT),
        expect(p.locator(".tblock-view img")).to_have_count(2, timeout=TIMEOUT),
        expect(p.locator(".embed--solver .task-derived")).to_contain_text("1114", timeout=TIMEOUT)))

    # ---- the File menu
    p.locator(".toolbar").get_by_role("button", name="Fil", exact=True).click()
    fm = p.get_by_role("dialog", name="Fil")
    r.check("'Fil' åbner Fil-menuen på Info med sættets navn", lambda: (
        expect(fm.locator(".fm-rail-item[aria-current=page]")).to_have_text("Info", timeout=TIMEOUT),
        expect(fm.get_by_label("Navn på eksamenssættet")).to_have_value(re.compile("."), timeout=TIMEOUT)))
    r.check("…og Gem er grå, når alt er gemt", lambda: expect(fm.locator(".fm-rail-item", has_text="Gem")).to_be_disabled(timeout=TIMEOUT))
    fm.locator(".fm-rail-item", has_text="Omdøb").click()
    name = fm.get_by_label("Navn på eksamenssættet")
    r.check("'Omdøb' sætter markøren i navnet", lambda: expect(name).to_be_focused(timeout=TIMEOUT))
    name.fill("Papirsæt UI-test")
    name.press("Enter")
    r.check("Enter omdøber sættet (også i statuslinjen)",
            lambda: expect(p.locator(".statusbar")).to_contain_text("Papirsæt UI-test", timeout=TIMEOUT))
    fm.locator(".fm-rail-item", has_text="Åbn").click()
    r.check("'Åbn' viser sættene grupperet, det åbne markeret", lambda: (
        expect(fm.locator(".fm-group-label").first).to_have_text("I dag", timeout=TIMEOUT),
        expect(fm.locator(".fm-row.is-current")).to_contain_text("Papirsæt UI-test", timeout=TIMEOUT)))
    fm.get_by_label("Søg efter navn eller filnavn").fill("zzzz-intet")
    r.check("søgning uden træf siger det på dansk", lambda: expect(fm.locator(".fm-empty")).to_contain_text("Intet eksamenssæt passer", timeout=TIMEOUT))
    fm.get_by_label("Søg efter navn eller filnavn").press("Escape")
    r.check("Esc i søgefeltet rydder det (menuen bliver åben)", lambda: (
        expect(fm.get_by_label("Søg efter navn eller filnavn")).to_have_value("", timeout=TIMEOUT),
        expect(fm).to_be_visible(timeout=TIMEOUT)))
    p.keyboard.press("Escape")
    r.check("Esc lukker Fil-menuen", lambda: expect(fm).to_have_count(0, timeout=TIMEOUT))
    p.keyboard.press("Control+o")
    r.check("Ctrl+O åbner Fil › Åbn", lambda: expect(fm.locator(".fm-rail-item[aria-current=page]")).to_have_text(re.compile("^Åbn"), timeout=TIMEOUT))
    p.keyboard.press("Escape")
    p.get_by_label("Sidens tekst").first.fill("Ændring der ikke er gemt")
    p.keyboard.press("Alt+f")
    r.check("Alt+F åbner Fil-menuen, og Gem har en prik", lambda: expect(fm.locator(".fm-rail-item .fm-dot")).to_be_visible(timeout=TIMEOUT))
    fm.locator(".fm-rail-item", has_text="Luk").click()
    ask = p.get_by_role("alertdialog")
    r.check("'Luk' med ændringer spørger om at gemme", lambda: expect(ask).to_contain_text("Gem ændringerne", timeout=TIMEOUT))
    ask.get_by_role("button", name="Annuller").click()
    r.check("Annuller bliver i sættet", lambda: expect(fm).to_be_visible(timeout=TIMEOUT))
    fm.locator(".fm-rail-item", has_text="Luk").click()
    ask.get_by_role("button", name="Gem", exact=True).click()
    r.check("'Gem' gemmer og lukker til Fil › Start", lambda: expect(p).to_have_url(re.compile(r"/$"), timeout=TIMEOUT))
    saved = p.request.get(f"{base}/api/examsets/{set_id}").json()
    def saved_change() -> None:
        assert "Ændring der ikke er gemt" in json.dumps(saved["work"], ensure_ascii=False), "ændringen blev ikke gemt"
    r.check("…og ændringen er gemt", saved_change)
    r.check("Start viser sættet under Seneste", lambda: expect(p.locator(".fm-row", has_text="Papirsæt UI-test")).to_be_visible(timeout=TIMEOUT))
    p.locator(".fm-row", has_text="Papirsæt UI-test").get_by_role("button", name=re.compile("^Flere handlinger")).click()
    p.get_by_role("menuitem", name="Slet …").click()
    p.get_by_role("alertdialog").get_by_role("button", name="Slet", exact=True).click()
    r.check("⋯ › Slet fjerner sættet fra listen", lambda: expect(p.locator(".fm-row", has_text="Papirsæt UI-test")).to_have_count(0, timeout=TIMEOUT))


def scenario_writing_field(r: Run, base: str) -> None:
    """The page as a writing field: navigation left, tools right, tools inserted into the page with / or the panel."""
    p = r.page
    set_id = p.request.post(f"{base}/api/examsets/blank", data={"title": "Skrivefelt-test"}).json()["id"]
    go(p, base, f"/saet/{set_id}")
    text = p.get_by_label("Sidens tekst").first
    text.click()
    p.keyboard.type("/xyz")
    menu = p.get_by_role("listbox", name="Indsæt i siden")
    r.check("'/' + et ukendt navn siger, at intet værktøj passer", lambda: expect(menu).to_contain_text("Intet værktøj", timeout=TIMEOUT))
    p.keyboard.press("Escape")
    r.check("Esc lukker menuen, men bliver i teksten", lambda: (
        expect(menu).to_have_count(0, timeout=TIMEOUT), expect(text).to_be_focused(timeout=TIMEOUT)))
    text.fill("Omregn 20 °C til kelvin:\n/k")
    r.check("'/k' finder Konverter", lambda: expect(menu.get_by_role("option", selected=True)).to_contain_text("Konverter", timeout=TIMEOUT))
    p.keyboard.press("Enter")
    conv = p.locator(".embed--convert")
    r.check("Enter sætter en konverter ind på siden", lambda: expect(conv.locator(".conv-result")).to_contain_text("293,15", timeout=TIMEOUT))
    conv.get_by_role("radio", name="°F").click()
    r.check("konverteren på siden regner om (68 °F)", lambda: expect(conv.locator(".conv-result")).to_contain_text("68", timeout=TIMEOUT))
    conv.get_by_role("button", name="Flere handlinger for Konverter").click()
    p.get_by_role("menuitem", name="Åbn i panel").click()
    panel = p.get_by_role("complementary", name="Konverter")
    r.check("'Åbn i panel' viser konverteren til højre med samme tal",
            lambda: expect(panel.get_by_role("radio", name="°F")).to_have_attribute("aria-checked", "true", timeout=TIMEOUT))
    conv.get_by_role("button", name="Flere handlinger for Konverter").click()
    p.get_by_role("menuitem", name="Fjern …").click()
    conv.get_by_role("button", name="Fjern", exact=True).click()
    r.check("'Fjern …' fjerner blokken efter bekræftelse", lambda: expect(p.locator(".page .embed")).to_have_count(0, timeout=TIMEOUT))
    r.check("…og teksten bliver", lambda: expect(p.locator(".page")).to_contain_text("Omregn 20 °C til kelvin", timeout=TIMEOUT))

    p.get_by_role("button", name="Opgave-solver", exact=True).click()
    tool = p.get_by_role("complementary", name="Opgave-solver")
    r.check("ikonstriben åbner Opgave-solver til højre", lambda: expect(tool).to_contain_text("Fri regning", timeout=TIMEOUT))
    tool.locator(".symbol-field input").fill("150 W")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    p.locator(".symbol-menu .choice-item", has_text="Elektrisk effekt").first.click()
    tool.get_by_role("button", name=re.compile("Indsæt i siden")).click()
    r.check("'Indsæt i siden' lægger solveren på siden med tallene",
            lambda: expect(p.locator(".embed--solver .task-row input").first).to_have_value("150 W", timeout=TIMEOUT))
    r.check("…og panelet viser, hvilke sider der har en solver",
            lambda: expect(tool.get_by_role("button", name=re.compile(r"^Opgave 1"))).to_be_visible(timeout=TIMEOUT))
    p.get_by_role("button", name="Opgave-solver", exact=True).click()
    r.check("et klik mere på ikonet lukker værktøjet", lambda: expect(tool).to_have_count(0, timeout=TIMEOUT))

    p.evaluate("document.activeElement && document.activeElement.blur()")
    p.keyboard.press("Alt+1")
    r.check("Alt+1 skjuler navigationen", lambda: expect(p.get_by_role("navigation", name="Navigation")).to_have_count(0, timeout=TIMEOUT))
    p.get_by_role("button", name="Vis navigation (Alt+1)").click()
    r.check("…og knappen i fanelinjen viser den igen", lambda: expect(p.get_by_role("navigation", name="Navigation")).to_be_visible(timeout=TIMEOUT))
    p.keyboard.press("Alt+2")
    r.check("Alt+2 åbner værktøjerne igen", lambda: expect(p.get_by_role("button", name="Vis/skjul værktøjer (Alt+2)")).to_have_attribute("aria-pressed", "true", timeout=TIMEOUT))

    p.evaluate("document.activeElement && document.activeElement.blur()")
    p.keyboard.press("Shift")
    p.keyboard.press("Shift")
    search = p.get_by_label("Søg i formler")
    r.check("⇧⇧ åbner Søg med fokus i feltet", lambda: expect(search).to_be_focused(timeout=TIMEOUT))
    search.fill("kalormtri")
    r.check("søgningen tåler stavefejl (Kalorimetri)", lambda: expect(p.locator("#tool-search-results .tool-row").first).to_contain_text("Kalorimetri", timeout=TIMEOUT))
    search.press("Enter")
    r.check("Enter åbner formlen i en fane", lambda: expect(p.locator(".tab--active")).to_contain_text("Kalorimetri", timeout=TIMEOUT))
    r.check("…som en midlertidig fane (kursiv)", lambda: expect(p.locator(".tab--active")).to_have_class(re.compile("tab--preview"), timeout=TIMEOUT))
    n_tabs = p.locator(".tab").count()
    p.keyboard.press("Shift")
    p.keyboard.press("Shift")
    search.fill("varmeledning")
    search.press("Enter")
    r.check("en ny formel erstatter den midlertidige fane", lambda: (
        expect(p.locator(".tab--active")).to_contain_text("Varmeledning", timeout=TIMEOUT),
        expect(p.locator(".tab", has_text="Kalorimetri")).to_have_count(0, timeout=TIMEOUT),
        expect(p.locator(".tab")).to_have_count(n_tabs, timeout=TIMEOUT)))
    p.locator(".tab--active").dblclick()
    r.check("dobbeltklik beholder fanen", lambda: expect(p.locator(".tab--active")).not_to_have_class(re.compile("tab--preview"), timeout=TIMEOUT))
    p.get_by_role("button", name="Ny side (opgave)").click()
    r.check("'+' ved Opgaver laver Opgave 2", lambda: expect(p.locator(".tab--active")).to_contain_text("Opgave 2", timeout=TIMEOUT))
    p.request.delete(f"{base}/api/examsets/{set_id}")


def scenario_gas(r: Run, base: str) -> None:
    """Topic 2: search finds it, an example recomputes, the solver does the ideal-gas task and v_rms."""
    p = r.page
    go(p, base, "/emne/heat")
    box = topic_search(p)
    box.fill("idealgas")
    r.check("søgning 'idealgas' finder Idealgasloven",
            lambda: expect(p.locator(".search-row").first).to_contain_text("Idealgasloven", timeout=TIMEOUT))
    box.fill("rms fart")
    p.locator(".search-row").first.wait_for(timeout=TIMEOUT)
    box.press("Enter")
    r.check("Enter åbner rms-farten i emnet Kinetisk gasteori",
            lambda: expect(p).to_have_url(re.compile(r"/emne/gas/v_rms$"), timeout=TIMEOUT))
    answer = p.locator(".example-answer")
    r.check("rms-farten for N₂ ved 300 K er 516,9 m/s", lambda: expect(answer).to_contain_text("516,9", timeout=TIMEOUT))
    pick = p.locator(".choice-btn").first
    pick.click()
    p.locator(".choice-menu .choice-item", has_text="helium").click()
    r.check("vælg helium → svaret regnes om (1368 m/s)", lambda: expect(answer).to_contain_text("1368", timeout=TIMEOUT))
    temp = p.locator(".inline-value").first
    temp.fill("1200 K")
    r.check("ret temperaturen til 1200 K → farten fordobles (2735 m/s)", lambda: expect(answer).to_contain_text("2735", timeout=TIMEOUT))

    go(p, base, "/emne/gas/ideal_gas")
    r.check("idealgas-eksemplet: 1,00 mol ved 20 °C og 1 atm fylder 24,05 L",
            lambda: expect(p.locator(".example-answer")).to_contain_text("24,05", timeout=TIMEOUT))

    sym = open_solver(p, base, "Kinetisk gasteori")
    rows = p.locator(".task-row")
    for entry, pick_label in [("n = 1 mol", None), ("20 C", "Temperatur (absolut)"), ("1 atm", None)]:
        sym.fill(entry)
        p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
        if pick_label:
            p.locator(".symbol-menu .choice-item", has_text=pick_label).first.click()
        else:
            sym.press("Enter")
    r.check("'1 atm' bliver til trykket p", lambda: expect(rows.last.locator(".task-sym")).to_contain_text("p", timeout=TIMEOUT))
    p.get_by_role("button", name="Find svar").click()
    derived = p.locator(".task-derived")
    r.check("solveren finder volumenet (0,02405 m³ = 24,05 L)", lambda: expect(derived).to_contain_text("0,02405", timeout=TIMEOUT))
    sym.fill("M = 28")
    p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
    sym.press("Enter")
    p.get_by_role("button", name="Find svar").click()
    r.check("molar masse '28' uden enhed giver en advarsel om kg/mol",
            lambda: expect(p.locator(".task-warnings").first).to_contain_text("kg/mol", timeout=TIMEOUT))
    rows.last.locator("input").fill("0,028")
    p.get_by_role("button", name="Find svar").click()
    r.check("med 0,028 kg/mol finder solveren rms-farten ved 20 °C (511,0 m/s)",
            lambda: expect(derived).to_contain_text("511,0", timeout=TIMEOUT))


def scenario_first_law(r: Run, base: str) -> None:
    """Topic 3: search, an example recomputes, and the solver needs the process before it uses process formulas."""
    p = r.page
    go(p, base, "/emne/heat")
    box = topic_search(p)
    box.fill("isoterm arbejde")
    p.locator(".search-row").first.wait_for(timeout=TIMEOUT)
    r.check("søgning 'isoterm arbejde' finder arbejdet ved konstant temperatur",
            lambda: expect(p.locator(".search-row").first).to_contain_text("Arbejde ved konstant temperatur", timeout=TIMEOUT))
    go(p, base, "/emne/first_law/adiabatic_temperature")
    answer = p.locator(".example-answer")
    r.check("adiabatisk kompression 1:8 af luft ved 20 °C giver 673,5 K", lambda: expect(answer).to_contain_text("673,5", timeout=TIMEOUT))
    p.locator(".choice-btn").first.click()
    p.locator(".choice-menu .choice-item", has_text="5/3").click()
    r.check("vælg γ = 5/3 → svaret regnes om (1173 K)", lambda: expect(answer).to_contain_text("1173", timeout=TIMEOUT))

    go(p, base, "/emne/first_law/isothermal_work")
    r.check("isoterm ekspansion 10 → 20 L: W = 3458 J", lambda: expect(p.locator(".example-answer")).to_contain_text("3458", timeout=TIMEOUT))
    sym = open_solver(p, base, "Termodynamikkens 1. hovedsætning")
    for entry, pick_label in [("n = 2 mol", None), ("300 K", "Temperatur (absolut)"), ("10 L", "Startvolumen"), ("20 L", "Slutvolumen")]:
        sym.fill(entry)
        p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)
        if pick_label:
            p.locator(".symbol-menu .choice-item", has_text=pick_label).first.click()
        else:
            sym.press("Enter")
    p.get_by_role("button", name="Find svar").click()
    r.check("uden proces beder solveren om at vælge processen",
            lambda: expect(p.locator(".task-process-note")).to_contain_text("Vælg processen", timeout=TIMEOUT))
    p.locator('select[aria-label="Proces"]').select_option("isoterm")
    p.get_by_role("button", name="Find svar").click()
    derived = p.locator(".task-derived")
    r.check("isoterm: solveren finder W = Q = 3458 J", lambda: (
        expect(derived.locator("li", has_text="Arbejde udført af gassen")).to_contain_text("3458", timeout=TIMEOUT),
        expect(derived.locator("li", has_text="Varme tilført gassen")).to_contain_text("3458", timeout=TIMEOUT)))
    r.check("…og ΔE_int = 0 er givet af processen",
            lambda: expect(derived.locator("li", has_text="Ændring i indre energi")).to_contain_text("givet af processen", timeout=TIMEOUT))
    r.check("ingen isobare formler blandes ind (intet tryk regnet ud)",
            lambda: expect(derived.locator("li", has_text="Tryk")).to_have_count(0, timeout=TIMEOUT))
    p.get_by_role("button", name="Nulstil").click()
    r.check("Nulstil fjerner også processen", lambda: expect(p.locator('select[aria-label="Proces"]')).to_have_value("", timeout=TIMEOUT))


def scenario_desktop(r: Run, base: str) -> None:
    """The desktop app (and the browser) open like Word: the start page is the File menu's Start."""
    p = r.page
    go(p, base, "/?app=desktop")
    start = p.locator(".fm")
    r.check("appen åbner på Fil › Start", lambda: expect(start.locator(".fm-rail-item[aria-current=page]")).to_have_text("Start", timeout=TIMEOUT))
    r.check("…med fokus i menuen, så piletaster virker", lambda: expect(start.locator(".fm-rail-item[aria-current=page]")).to_be_focused(timeout=TIMEOUT))
    r.check("…som Fil-menuen: med Tilbage-knap og uden Fil-knap i topbaren", lambda: (
        expect(start.locator(".fm-rail-back")).to_be_visible(timeout=TIMEOUT),
        expect(p.locator(".toolbar").get_by_role("button", name="Fil", exact=True)).to_have_count(0, timeout=TIMEOUT)))
    p.keyboard.press("Control+o")
    r.check("Ctrl+O viser Åbn på startsiden", lambda: expect(start.locator(".fm-rail-item[aria-current=page]")).to_have_text(re.compile("^Åbn"), timeout=TIMEOUT))


def scenario_views(r: Run, base: str) -> None:
    """The view switch (Opgaver · Formler · Værktøjer), the tools page and the formula page's actions."""
    p = r.page
    go(p, base, "/emne/heat/linear_expansion")
    switch = p.get_by_role("navigation", name="Visning")
    r.check("skiftet viser Formler som aktiv på en formelside",
            lambda: expect(switch.get_by_role("link", name="Formler")).to_have_attribute("aria-current", "page", timeout=TIMEOUT))
    r.check("formelsiden har 'På denne side' med Symboler",
            lambda: expect(p.get_by_role("complementary", name="På denne side")).to_contain_text("Symboler", timeout=TIMEOUT))
    p.get_by_role("button", name="Se eksamensudregninger").click()
    r.check("'Se eksamensudregninger' åbner listen (tom indtil videre)",
            lambda: expect(p.get_by_role("region", name="Eksamensudregninger")).to_contain_text("ingen eksamensudregninger", timeout=TIMEOUT))
    switch.get_by_role("link", name="Værktøjer").click()
    r.check("Værktøjer åbner værktøjerne for samme emne", lambda: expect(p).to_have_url(re.compile(r"/vaerktoejer/heat$"), timeout=TIMEOUT))
    r.check("Emne-menuen viser emnet på værktøjssiden", lambda: expect(p.locator(".topic-menu")).to_contain_text("Temperatur og varme", timeout=TIMEOUT))
    p.get_by_role("option", name="Massefylde").click()
    r.check("et værktøj under emnet viser sin tabel",
            lambda: expect(p.locator(".tool-table")).to_contain_text("Vand", timeout=TIMEOUT))
    p.get_by_role("navigation", name="Visning").get_by_role("link", name="Formler").click()
    r.check("Formler fører tilbage til den sidste formel",
            lambda: expect(p).to_have_url(re.compile(r"/emne/heat/linear_expansion$"), timeout=TIMEOUT))


def scenario_new_sims(r: Run, base: str) -> None:
    """Exercise the four generic simulators: Skråplan, Bevægelsesgrafer, Kraftmoment, Lineær regression."""
    p = r.page
    # 1. Skråplan og friktion (forces): m=2 kg, theta=30°, mus=0.40, muk=0.30, F=0 -> slides down with a = -g*(sin30 - 0.30*cos30) = -2.359 m/s²
    go(p, base, "/vaerktoejer/forces")
    p.get_by_role("option", name="Skråplan og friktion").click()
    r.check("Skråplan beregner acceleration ned ad planet (−2,359 m/s²)",
            lambda: expect(p.locator(".sim")).to_contain_text("2,359", timeout=TIMEOUT))
    p.get_by_role("button", name="To klodser oven på hinanden").click()
    r.check("To klodser viser fælles acceleration (5,000 m/s²)",
            lambda: expect(p.locator(".sim")).to_contain_text("5,000 m/s²", timeout=TIMEOUT))

    # 2. Bevægelsesgrafer og mødepunkt (kinematics): a=1 for 1s, a=0.5 for 1s -> x(2)=1.75 m, v(2)=1.5 m/s
    go(p, base, "/vaerktoejer/kinematics")
    p.get_by_role("option", name="Bevægelsesgrafer og mødepunkt").click()
    r.check("Stykvis bevægelse finder x(2 s) = 1,750 m",
            lambda: expect(p.locator(".sim")).to_contain_text("1,750 m", timeout=TIMEOUT))
    p.get_by_role("button", name="To legemer (mødepunkt)").click()
    r.check("To legemer finder mødetid 24,00 s (cykel vs. motorcykel)",
            lambda: expect(p.locator(".sim")).to_contain_text("24,00 s", timeout=TIMEOUT))

    # 3. Kraftmoment og impulsmoment (rotation): F1=-20N at x=-1.5m (+30 N·m), F2=-30N at x=1.0m (-30 N·m) -> sum = 0 (ligevægt)
    go(p, base, "/vaerktoejer/rotation")
    p.get_by_role("option", name="Kraftmoment og impulsmoment").click()
    r.check("Kraftmoment genkender ligevægt (Στ = 0 N·m)",
            lambda: expect(p.locator(".sim")).to_contain_text("ligevægt", timeout=TIMEOUT))
    p.get_by_role("button", name="Impulsmomentbevarelse").click()
    r.check("Impulsmomentbevarelse finder ω_efter = 5,000 rad/s",
            lambda: expect(p.locator(".sim")).to_contain_text("5,000 rad/s", timeout=TIMEOUT))

    # 4. Lineær regression og linearisering (uncertainty): pendulum T² vs l -> slope ≈ 4.04
    go(p, base, "/vaerktoejer/uncertainty")
    p.get_by_role("option", name="Lineær regression og linearisering").click()
    r.check("Lineær regression finder hældning for T² mod l (≈ 4,04)",
            lambda: expect(p.locator(".sim")).to_contain_text("4,0", timeout=TIMEOUT))


SCENARIOS = {
    "skrivebord": scenario_desktop,
    "søg": scenario_search,
    "liste": scenario_tree,
    "eksempel": scenario_example,
    "solver": scenario_solver,
    "fryser": scenario_freezer,
    "opgave": scenario_exercise,
    "eksamenssæt": scenario_examset,
    "papir": scenario_paper,
    "gas": scenario_gas,
    "førstelov": scenario_first_law,
    "skrivefelt": scenario_writing_field,
    "visning": scenario_views,
    "simuleringer": scenario_new_sims,
}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="http://127.0.0.1:8765")
    ap.add_argument("--only", default="", help="kommasepareret: " + ",".join(SCENARIOS))
    ap.add_argument("--headed", action="store_true", help="vis browseren")
    ap.add_argument("--out", default="", help="mappe til skærmbilleder af fejl")
    ap.add_argument("--browser", default=shutil.which("chromium") or "", help="sti til Chromium")
    a = ap.parse_args()
    out = Path(a.out or tempfile.mkdtemp(prefix="ui-check-"))
    out.mkdir(parents=True, exist_ok=True)
    chosen = [s.strip() for s in a.only.split(",") if s.strip()] or list(SCENARIOS)

    started = time.time()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=a.browser or None, headless=not a.headed, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        console_errors: list[str] = []
        # 422 = the API rejecting input we typed wrong on purpose; any other console error is a bug
        page.on("console", lambda m: console_errors.append(m.text)
                if m.type == "error" and "status of 422" not in m.text else None)
        page.on("pageerror", lambda e: console_errors.append(str(e)))
        run = Run(page, out)
        for name in chosen:
            print(f"\n[{name}]")
            run.scenario = name
            try:
                SCENARIOS[name](run, a.base)
            except Exception as exc:  # noqa: BLE001 - a broken scenario is a failure, not a crash
                run.results.append((name, "scenariet kunne køre færdigt", False, str(exc).splitlines()[0][:160]))
                print(f"  FAIL  scenariet stoppede: {str(exc).splitlines()[0][:160]}")
        for set_id in _TEMP_SETS:
            page.request.delete(f"{a.base}/api/examsets/{set_id}")
        run.scenario = "konsol"
        run.check("ingen JavaScript-fejl i konsollen", lambda: (_ for _ in ()).throw(AssertionError("; ".join(console_errors[:3])))
                  if console_errors else None)
        browser.close()

    failed = [x for x in run.results if not x[2]]
    print(f"\n{len(run.results) - len(failed)}/{len(run.results)} OK på {time.time() - started:.1f} s"
          + (f" – skærmbilleder af fejl i {out}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
