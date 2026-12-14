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
import re
import shutil
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import Page, expect, sync_playwright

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


# ---------------------------------------------------------------------------------------- scenarios

def scenario_search(r: Run, base: str) -> None:
    p = r.page
    go(p, base, "/")
    box = p.get_by_label("Søg i formler og emner")
    r.check("søgefeltet har fokus når forsiden åbner", lambda: expect(box).to_be_focused(timeout=TIMEOUT))
    box.fill("kalormtri")
    r.check("stavefejl 'kalormtri' finder Kalorimetri øverst",
            lambda: expect(p.locator(".search-row").first).to_contain_text("Kalorimetri", timeout=TIMEOUT))
    box.fill("varmestraling")
    p.locator(".search-row").first.wait_for(timeout=TIMEOUT)
    box.press("Enter")
    r.check("Enter åbner det øverste resultat (Varmestråling)",
            lambda: expect(p).to_have_url(re.compile(r"/emne/heat/radiation$"), timeout=TIMEOUT))
    go(p, base, "/")
    box = p.get_by_label("Søg i formler og emner")
    box.fill("udvid")
    p.locator(".search-row").nth(1).wait_for(timeout=TIMEOUT)
    second = p.locator(".search-row").nth(1).locator(".search-title").inner_text()
    box.press("ArrowDown")
    box.press("Enter")
    r.check("↓ + Enter åbner det andet resultat",
            lambda: expect(p.locator(".tab--active")).to_contain_text(second, timeout=TIMEOUT))
    go(p, base, "/")
    box = p.get_by_label("Søg i formler og emner")
    box.fill("xyz")
    r.check("ingen træf giver en forklarende besked", lambda: expect(p.locator(".search-empty")).to_be_visible(timeout=TIMEOUT))
    box.press("Escape")
    r.check("Escape tømmer søgefeltet", lambda: expect(box).to_have_value("", timeout=TIMEOUT))
    p.locator(".welcome-title").click()
    p.keyboard.press("Shift")
    p.keyboard.press("Shift")
    r.check("Shift to gange giver søgefeltet fokus", lambda: expect(box).to_be_focused(timeout=TIMEOUT))
    p.locator(".project-row").first.click()
    r.check("klik på emne-boksen åbner emnet", lambda: expect(p).to_have_url(re.compile(r"/emne/heat"), timeout=TIMEOUT))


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


def _solver(p: Page, base: str):
    go(p, base, "/emne/heat/kelvin")
    p.get_by_role("tab", name="Opgave-solver").click()
    return p.locator(".symbol-field input")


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
    cval.fill("4186 kJ(kg*K)")
    cval.press("Enter")
    r.check("urealistisk enhed (4186 kJ/(kg·K)) giver en advarsel", lambda: expect(p.locator(".task-warnings")).to_contain_text("urealistisk", timeout=TIMEOUT))
    r.check("…og feltet bliver markeret", lambda: expect(rows.nth(3)).to_have_class(re.compile("task-row--warn"), timeout=TIMEOUT))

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


def scenario_converter(r: Run, base: str) -> None:
    p = r.page
    go(p, base, "/")
    p.evaluate("localStorage.removeItem('physix.converter')")
    go(p, base, "/")
    p.get_by_role("button", name="Konverter").click()
    panel = p.get_by_role("complementary", name="Konverter")
    r.check("knappen 'Konverter' åbner værktøjsvinduet", lambda: expect(panel).to_be_visible(timeout=TIMEOUT))
    r.check("20 °C omregnes til K mens man skriver", lambda: expect(panel.locator(".conv-result")).to_contain_text("293,15", timeout=TIMEOUT))
    frm = panel.get_by_label("Fra")
    frm.fill("50 °C")
    frm.press("Enter")
    r.check("ny værdi + Enter omregner (323,15 K)", lambda: expect(panel.locator(".conv-result")).to_contain_text("323,15", timeout=TIMEOUT))
    panel.get_by_role("radio", name="°F").click()
    r.check("klik på en enhed skifter mål (°F)", lambda: expect(panel.locator(".conv-result")).to_contain_text("122", timeout=TIMEOUT))
    frm.fill("5 kg")
    r.check("forkert dimension giver en forklaring", lambda: expect(panel.locator(".conv-error")).to_be_visible(timeout=TIMEOUT))
    panel.get_by_label("Luk konverter").click()
    r.check("× lukker konverteren", lambda: expect(panel).to_have_count(0, timeout=TIMEOUT))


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


SCENARIOS = {
    "søg": scenario_search,
    "liste": scenario_tree,
    "eksempel": scenario_example,
    "solver": scenario_solver,
    "fryser": scenario_freezer,
    "opgave": scenario_exercise,
    "konverter": scenario_converter,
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
