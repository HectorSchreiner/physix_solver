<!-- Titel som issuet, fx "Kapitel 2 – Kinetisk gasteori". PR fra topic/<id> til main. -->

Closes #

## Hvad er bygget
-

## Sådan har jeg tjekket facit
<!-- For hvert interaktivt eksempel: tallene og svaret, og hvordan det er tjekket (i hånden, SymPy, lærebogseksempel). -->
| Eksempel | Svar i appen | Tjek |
|---|---|---|
|  |  |  |

## Definition of done
- [ ] Alle formler fra issuet er med (eller forklaret her, hvorfor ikke)
- [ ] Hver formel har summary, symbols, use_when, steps (+ calc og interaktivt eksempel, hvor det kan regnes)
- [ ] Opgave-solveren løser issuets typiske opgave
- [ ] `scripts/ui_check.py` har et scenarie for emnet, og hele kørslen er OK (indsæt sidste linje: `N/N OK`)
- [ ] `npm run build` og `uv run pytest -q` består
- [ ] Ingen eksamens-PDF'er, slides, sidebilleder eller eksamenstekst i diff'en
- [ ] Commits står i mit navn (ingen `Co-Authored-By` fra et AI-værktøj)
