# Bidrag til Physix

Tak fordi du vil hjælpe! Projektet bygges **ét emne (kapitel) ad gangen**, og hvert emne er et issue
med alt, hvad du skal bruge: formlerne, hvilke størrelser solveren skal kende, et typisk
opgaveeksempel og en tjekliste. Du bruger din egen kodeagent (Claude Code, Codex, Cursor …) – den
følger [AGENTS.md](AGENTS.md) og skills i `.claude/skills/`.

## 1. Tag et issue

1. Find et åbent issue med label `emne` på GitHub. Start gerne med **Kapitel 2 – Kinetisk gasteori**
   (label `good first issue`): det ligner emne 1 mest.
2. Skriv en kommentar på issuet: *"Jeg tager den"*, så to ikke laver det samme.
3. Hvert emne har sin egen branch på GitHub: `git fetch && git switch topic/<id>` (id'et står i
   issuet, fx `topic/gas`). Push dit arbejde dertil, og lav til sidst en PR fra `topic/<id>` til `main`.

## 2. Opsætning (én gang)

```bash
git clone https://github.com/HectorSchreiner/physix_solver.git && cd physix_solver
uv sync                                   # Python + Playwright (bruger din systems Chromium)
(cd frontend && npm install && npm run build)
uv run physix --port 8765                 # http://127.0.0.1:8765
uv run python scripts/ui_check.py         # skal slutte med "N/N OK"
```

Har du ikke Chromium i `PATH`, så giv stien: `--browser /sti/til/chromium` (eller installér Chromium).

## 3. Lad din agent bygge emnet

Giv agenten issuet og bed den følge `AGENTS.md`. Med Claude Code fx:

> Læs AGENTS.md og issue #<nr>. Byg emnet med skill'en add-topic, og kør definition of done
> til sidst. Commit som mig, ikke som dig.

Agenten skal ikke opfinde noget: formlerne står i `data/notes/formulas_vol2.md` og i issuet, og
`backend/physix/content/topics/heat.yaml` er skabelonen.

## 4. Tjek selv, før du laver en PR

- Kør appen og prøv emnet som studerende: søg efter det, ret tal i eksemplerne, løs en typisk opgave
  i opgave-solveren med Enter, skriv en forkert enhed.
- `uv run python scripts/ui_check.py` → alle tjek OK.
- `git status` → **ingen** filer under `docs/exam_sets`, `data/figures`, `data/exams`,
  `data/notes/slides` eller `topics/local`.
- Commits står i **dit** navn. Fjern linjer som `Co-Authored-By: <AI-værktøj>` fra commit-beskeder.

Lav så en PR fra `topic/<id>` til `main` med samme titel som issuet, `Closes #<nr>` og tjeklisten fra issuet udfyldt.

## DTU-materiale lokalt (må ikke committes)

Repoet er offentligt, så DTU's materiale ligger kun hos dig:

| Hvad | Hvor du henter det | Hvor du lægger det |
|---|---|---|
| Gamle eksamenssæt og facitlister | DTU Learn → 10060 → *Exam* → *Old exam sets* og *Exam preparation* | `docs/exam_sets/` |
| Forelæsningsslides (efterår) | DTU Learn → 10060 → *Slides* | `data/notes/slides/` |
| Eksamensopgaver til et emne | Du skriver dem selv ud fra eksamenssættene (skill: `add-exam-exercises`) | `backend/physix/content/topics/local/<emne>.exercises.yaml` |

Alle tre steder står i `.gitignore`. Formlerne fra slides findes allerede som egne noter i
`data/notes/formulas_vol2.md` og `data/notes/formelsamling_efteraar.pdf`, så du behøver ikke slides
for at bygge et emne.

## Spørgsmål

Skriv på issuet. Er noget i AGENTS.md uklart for din agent, så skriv det også – så forbedrer vi guiden.
