# Physix – agent guide

You are helping build **Physix**, an offline study tool for the DTU course **10060 Physics (PF)**,
fall syllabus (*University Physics* Vol. 2: thermodynamics and electromagnetism, plus gravitation).
The app is built **one topic (chapter) at a time**. Topic 1, *Temperatur og varme*, is finished and is
the reference for everything you build: copy its patterns.

Read this file completely before you change anything. Then follow the skill for your task.

## Your task in one sentence

Pick an open issue, build exactly what it asks for in the same shape as topic 1, prove it works with
`scripts/ui_check.py`, and open a pull request that ticks every box in the issue.

## Hard rules (never break these)

1. **Offline at runtime.** The app is used during exams without internet. No CDN, web-font URL, remote
   API, telemetry or runtime LLM call. Frontend assets are bundled by Vite.
2. **Deterministic maths.** SymPy and pint only (NumPy/SciPy if really needed). No randomness.
3. **g = 9.82 m/s²** (DTU convention). Constants live in `backend/physix/core/units.py`.
4. **No copyrighted material in git.** The repo is public. Never commit DTU exam PDFs, answer keys,
   lecture slides, page images of exams, other people's notes, or exam question text. They are in
   `.gitignore`; exam exercises go in the local folder `backend/physix/content/topics/local/`.
   Formulas, your own explanations and your own worked examples are fine.
5. **Every answer you put in the app is derived.** Compute it (with the app's own calculator or
   SymPy) and, when you have it locally, compare with the official answer key. Never guess.
6. **No references to lectures, exam sets or book chapters in the UI.** Show the information only.
7. **UI text is Danish**, plain and short. Code, comments and commit messages are English.
8. **Interaction details matter.** Enter submits, Escape closes, ↑/↓ move, every value field shows its
   unit, wrong input gets a Danish message. `scripts/ui_check.py` must pass before you open a PR.

## Setup

```bash
nix develop                 # optional dev shell (python, uv, node, poppler, typst)
uv sync                     # Python deps incl. Playwright (uses the system Chromium, no download)
cd frontend && npm install && npm run build && cd ..
uv run physix --port 8765   # app on http://127.0.0.1:8765 (restart after backend/YAML changes)
uv run python scripts/ui_check.py   # drives the UI in Chromium; must end with "N/N OK"
```

Material you need but must not commit (exam sets, slides): see `CONTRIBUTING.md` → *DTU-materiale lokalt*.
`data/notes/formulas_vol2.md` lists every formula from the fall slides per topic, with slide references,
and `data/notes/formelsamling_efteraar.pdf` is the same as a printed formula sheet. Start there.

## How a topic is built

A topic is **one YAML file** plus nothing else in most cases:

```
backend/physix/content/topics/<id>.yaml          the topic (committed)
backend/physix/content/topics/local/<id>.exercises.yaml   exam exercises (local only, git-ignored)
```

`backend/physix/content/topics/heat.yaml` is the reference. Its parts:

| Key | What it is | Shown where |
|---|---|---|
| `id`, `order`, `title`, `summary` | Topic identity | Home page card, search |
| `quantities` | Shared physical quantities (`id`, `sym` LaTeX, `label`, SI `unit`). Flags: `delta` (temperature difference), `material` (a material constant: only computed from numbers the user typed), `const` (known constant), `magnitude` (used as a positive size), `range` (typical SI range → warning outside), `common` (typical values offered as one-click chips) | Task solver ("Opgave-solver") |
| `rules` | Warnings for likely mix-ups (`if_given`, `unless_given`, `text`) | Task solver |
| `groups` | Sections of the formula list | Left tool window |
| `tables` | Reference tables (materials, constants) | Under a formula |
| `formulas[]` | One entry per formula, see below | Left list + focus view |

Each formula:

```yaml
- id: linear_expansion            # snake_case, unique in the topic
  group: udvidelse
  name: Længdeudvidelse           # Danish, short
  latex: '\Delta L = \alpha\, L\, \Delta T'
  calc:                           # makes the formula computable (example + task solver)
    equation: 'Delta_L = alpha*L*Delta_T'          # SymPy syntax
    vars:
      - {name: Delta_L, q: dL, sym: '\Delta L', label: Længdeændring, unit: m}
      - {name: alpha, q: alpha, sym: '\alpha', label: Længdeudvidelseskoefficient, unit: 1/K, default: '12e-6'}
      - {name: Delta_T, q: dT, sym: '\Delta T', label: Temperaturændring, unit: K, delta: true, default: '35 K'}
  summary: One or two Danish sentences: what the formula says.
  symbols: [{sym: '\Delta L', name: Længdeændring, unit: m}, ...]
  use_when: [Danish bullet, ...]   # when do you reach for this formula
  steps: [Danish step, ...]        # how to use it, in order
  example:                          # interactive: numbers/materials are editable in the sentence
    text: Hvor stort et mellemrum skal der være mellem skinner af {alpha} på {L}, hvis de kan blive {Delta_T} varmere?
    find: Delta_L
    unit: mm
    inputs:
      L: {value: '10,0 m'}
      Delta_T: {value: '35,0 °C'}
      alpha:
        choices: [{label: stål, value: '12e-6', hint: 'α = 12·10⁻⁶ /K'}, ...]
  table: expansion                  # optional, key in `tables`
```

The `q` of a calc variable links it to a shared quantity, so the task solver can chain formulas
(V → m → Q → t). Give two variables the same `q` **only if they are physically the same quantity in a
task**. If a quantity means something different in another formula (heat flow P vs. electric power
P_el), make a new quantity.

YAML gotchas: quote any value containing `: ` or `, ` inside `{...}` (a comma in a flow mapping
splits the value), and write exponents as `1.0e+5` or plain numbers.

## Definition of done (for every topic PR)

- [ ] Every formula from the topic's section in `data/notes/formulas_vol2.md` is in the YAML (or the PR says why not).
- [ ] Every formula has `summary`, `symbols`, `use_when`, `steps` and, if it can be computed, `calc` and an interactive `example`.
- [ ] Each example's answer is checked by hand or by SymPy (write the check in the PR description).
- [ ] Quantities are linked with `q` so the task solver chains them; flags (`material`, `magnitude`, `range`, `common`) are set.
- [ ] `scripts/ui_check.py` has a new scenario for the topic (search finds it, an example recomputes, the solver solves a typical task) and the whole run passes.
- [ ] `npm run build` passes; `uv run pytest -q` passes.
- [ ] No copyrighted file is staged (`git status` shows nothing under `docs/exam_sets`, `data/figures`, `data/exams`, `data/notes/slides`, `topics/local`).
- [ ] Commits are authored by you (the human contributor), not by an AI tool.

## Architecture (what exists)

```
backend/physix/
  app.py            FastAPI: /api/topics, /api/topics/{id}, POST …/formulas/{fid}/solve,
                    POST …/explore (task solver), POST /api/convert, POST /api/units/dimension;
                    serves frontend/dist
  topics.py         loads content/topics/*.yaml (+ local exercises), adds unit dimensions
  calc.py           solve() calculator, explore() task solver, convert_quantity()
  core/units.py     pint parsing (forgiving: "20 C", "kJ(kg*K)", decimal comma), constants, formatting
frontend/src/
  pages/Home.tsx        topic cards + fuzzy search (fuzzy.ts)
  pages/Topic.tsx       tool window (formulas, exam exercises, task solver) + focus view
  components/           InteractiveExample, TaskSolver (symbols.ts, numfmt.ts), Converter, Math (KaTeX)
scripts/ui_check.py     Playwright interaction checks
data/notes/             formulas_vol2.md (all fall formulas), formelsamling_efteraar.typ/.pdf
```

Legacy skeleton from an earlier version (`categories.py`, `core/registry.py`, `solvers/`, `exams.py`,
`verify.py`, `sims.py`, the old frontend pages) is unused. Do not build on it; do not delete it either
unless an issue asks you to.

## Skills (in `.claude/skills/`, usable by Claude Code and readable by any agent)

- `add-topic` – build a new topic (chapter) end to end. **Start here for every "Kapitel" issue.**
- `add-exam-exercises` – add exam questions for a topic to your *local* exercises file.
- `ui-check` – run and extend the interaction checks.

## Workflow

Every topic has its own branch on GitHub, `topic/<id>` (e.g. `topic/gas`), created from `main`.

1. Comment on the issue that you take it. `git fetch && git switch topic/<id>` (the branch already exists).
2. Follow the `add-topic` skill. Commit and push to `topic/<id>` as often as you like.
3. Run the definition-of-done checklist. Fix until everything passes.
4. Open a PR from `topic/<id>` into `main`, titled like the issue, with `Closes #<n>`, the checklist
   ticked, and how you verified the example answers. Merge `main` into your branch first if it moved.
