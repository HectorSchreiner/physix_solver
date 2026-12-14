---
name: ui-check
description: Use when anything in frontend/ or an API the UI calls has changed, when adding an interactive feature (input, dropdown, search, keyboard shortcut, button), or when the user reports that clicking, typing or pressing Enter "doesn't work". Drives the real app in Chromium and checks every small interaction.
---

# UI check: test the small interactions like a student would

A build that compiles and an API that answers is not a working UI. In this project the bugs
the user found were all interaction details: Enter in an empty field added a random quantity,
"kW" + a bare number was read as W, a unit typed without "/" failed. Screenshots did not catch
any of them. `scripts/ui_check.py` types, clicks and presses keys in a real Chromium and asserts
the outcome.

## Run it

```bash
cd frontend && npm run build && cd ..          # the server serves frontend/dist
uv run physix --port 8765                       # restart it after backend or YAML changes (topics are cached)
uv run python scripts/ui_check.py               # all scenarios, ~15 s
uv run python scripts/ui_check.py --only solver,opgave --headed   # a subset, with a visible browser
```

Every check prints PASS/FAIL; a failure saves a full-page screenshot (path in the output).
Read every failing screenshot before deciding whether the app or the check is wrong.
Report the final `N/N OK` line to the user. A run with failures is not "done".

## When you change or add an interactive feature

Add checks to the matching scenario in `scripts/ui_check.py` (or a new scenario in `SCENARIOS`)
in the same change. Each check is one user action and one visible outcome:

```python
sym.fill("1,5 kW")
p.locator(".symbol-menu").wait_for(timeout=TIMEOUT)     # wait for what the user would wait for
sym.press("Enter")
r.check("'1,5 kW' + Enter tilføjer P med værdien",       # name it as the user would describe it
        lambda: expect(rows.nth(0).locator("input")).to_have_value("1,5 kW", timeout=TIMEOUT))
```

Use `expect(...)` with a timeout, never `sleep`: results arrive after a debounce and an API call.

## Interaction checklist (one check each, for every new control)

| Detail | What must happen |
|---|---|
| Enter | Submits / confirms in every text field (search opens result, solver runs, example field blurs, exercise checks) |
| Enter in an empty field | Does the form's main action, never picks a random suggestion |
| Escape | Closes the open menu or clears the search |
| ↑ / ↓ | Move through lists, menus and the formula tree |
| Focus | Lands where the user types next (new row's value field, search on page load) |
| Units | Every value field shows its unit; a bare number uses that unit; typed units are converted |
| Forgiving input | Decimal comma, `kJ(kg*K)`, `J/kgK`, `°C` inside units, `dT = 80 °C` |
| Wrong input | A Danish message that says what to type instead; the message clears when fixed |
| Implausible input | A warning (e.g. 4186 kJ/(kg·K)), not a silent wrong answer |
| Live results | Changing a value updates the answer without pressing a button |
| No dead clicks | Every chip, option and link does something visible |
| Console | No JavaScript errors (422 from deliberately wrong input is allowed) |

## Common mistakes

- Testing only the happy path. Add the wrong-input and empty-input check for each field.
- Asserting on exact formatting the UI is free to change (`8.191e5` vs `8,191·10⁵`): assert the meaning (`re.compile("tid", re.I)`, the number's digits).
- Forgetting to restart the server: the API still serves the old YAML and checks fail for the wrong reason.
- Fixing the check instead of the app. Decide from the screenshot which one is wrong, and say which.
