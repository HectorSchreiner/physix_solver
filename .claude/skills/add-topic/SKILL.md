---
name: add-topic
description: Use when building a new topic (chapter) of the Physix app, e.g. an issue titled "Kapitel 2 – Kinetisk gasteori", or when adding formulas, interactive examples or task-solver quantities to a topic YAML.
---

# Build a topic end to end

Topic 1 (`backend/physix/content/topics/heat.yaml`) is the reference. A new topic is a new YAML
file in the same shape; the backend and UI pick it up automatically. Read `AGENTS.md` first.

## Steps

1. **Collect the formulas.** Open `data/notes/formulas_vol2.md`, find the section named in your
   issue, and list every formula. The issue also lists them. The slide references (`[M02 p38]`) tell
   you where to look if you have the slides locally; never copy slide text, write your own.

2. **Create the file** `backend/physix/content/topics/<id>.yaml` by copying the top of `heat.yaml`:
   `id`, `order` (next number), `title` (Danish), `summary` (one Danish sentence, no chapter numbers).

3. **Define `quantities` first.** One entry per physical quantity a student could be given in a
   task. Reuse the ids from `heat.yaml` where the quantity is the same (`m`, `Q`, `t`, `P`, `V`,
   `dT`, `T_start`, `T_end`, …) so topics stay consistent. Set the flags:
   - `material: true` for material constants (c, ρ, molar mass, …) and `common:` with 2–4 typical values,
   - `magnitude: true` for sizes that the answer options give as positive numbers (Q, t, W, ΔT, …),
   - `range: [lo, hi]` in SI for anything where a unit slip (J vs kJ, L vs m³) is likely,
   - `delta: true` for temperature differences, `const:` for constants (with the value).

4. **Groups**, then **formulas**: for each formula write `id`, `group`, `name`, `latex`, `summary`,
   `symbols`, `use_when`, `steps`. Danish, short, aimed at a student in an exam.

5. **Make it computable**: add `calc` with a SymPy `equation` (`lhs = rhs`, names = var names)
   and `vars` linked by `q`. Give every input a `default` (the example's numbers).

6. **Interactive example**: a short Danish task sentence with `{var}` placeholders, `find`, the
   answer `unit`, and `inputs` (`value` for numbers, `choices` for materials). Choose numbers that
   give a clean, checkable answer.

7. **Verify every example** before you go on:
   ```bash
   uv run python - <<'EOF'
   from physix.topics import topic
   from physix.calc import solve
   t = topic("<id>")
   for f in t["formulas"]:
       ex = f.get("example")
       if ex and f.get("calc"):
           vals = {k: (v.get("value") or next(c["value"] for c in v["choices"]
                   if c["label"] == v.get("default", v["choices"][0]["label"])))
                   for k, v in ex["inputs"].items()}
           print(f["id"], solve(f, ex["find"], vals, ex.get("unit"))["display"])
   EOF
   ```
   Check each printed answer by hand (or against a textbook example) and note it in the PR.

8. **Task solver**: run `explore` with the givens of a typical exam task for the topic and check
   that it reaches the answer and gives sensible hints:
   ```bash
   uv run python -c "from physix.topics import topic; from physix.calc import explore; \
   print(explore(topic('<id>'), {'m': '2 kg', 'dT': '10 K'}, target='Q'))"
   ```
   If it stops early, a link (`q`) or a helper formula is missing. If it uses a value in the wrong
   place, the `q` is shared by two quantities that are not the same: split it.

9. **UI checks**: add a scenario `scenario_<id>` to `scripts/ui_check.py` (search finds the topic,
   one example recomputes after editing a number, the solver solves the typical task), register it
   in `SCENARIOS`, rebuild, restart the server and run the whole file. All checks must pass.

10. **Exam exercises (optional, local)**: use the `add-exam-exercises` skill. They are never committed.

## Common mistakes

| Mistake | Fix |
|---|---|
| Comma inside a `{...}` value (`label: Effekt (motor, pumpe)`) silently cuts the label | Quote it: `label: 'Effekt (motor, pumpe)'` |
| Same `q` for two different things (heat flow P and electric power P) | Two quantities: `P` and `P_el` |
| A material constant gets "computed" from another formula's result | `material: true` on the quantity |
| Negative time or heat in the solver | `magnitude: true` on the quantity |
| Example answer not checked | Run step 7 and compare by hand |
| References like "kap. 2" or "fra forelæsningen" in the UI text | Remove: show only the information |
| Forgot to restart `uv run physix` after editing YAML | Topics are cached at start-up |
