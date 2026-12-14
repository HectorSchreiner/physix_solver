# Roadmap

Physix bygges ét emne ad gangen. Hvert emne har et issue (label [`emne`](https://github.com/HectorSchreiner/physix_solver/issues?q=is%3Aissue+label%3Aemne))
og sin egen branch `topic/<id>`. Emne 1 er referencen: kopiér dens mønstre.

| # | Emne | Topic-id / branch | Afhænger af | Status |
|---|---|---|---|---|
| 1 | Temperatur og varme | `heat` | – | ✅ færdigt |
| 2 | Kinetisk gasteori | `topic/gas` | 1 | 🟢 klar – *good first issue* |
| 3 | Termodynamikkens 1. hovedsætning | `topic/first_law` | 2 | 🟡 venter på 2 (kan startes) |
| 4 | Termodynamikkens 2. hovedsætning | `topic/second_law` | 3 | 🟡 venter på 3 (kan startes) |
| 5 | Gravitation | `topic/gravitation` | – | 🟢 klar |
| 6 | Elektriske ladninger og felter | `topic/electric_field` | – | 🟢 klar |
| 7 | Elektrisk potential | `topic/potential` | 6 | 🟡 venter på 6 |
| 8 | Strøm, modstand og emf | `topic/current` | 7 | 🟡 venter på 7 |
| 9 | Magnetiske kræfter og felter | `topic/magnetic_force` | 8 | 🟡 venter på 8 |
| 10 | Magnetfelter fra strømme | `topic/magnetic_sources` | 9 | 🟡 venter på 9 |
| 11 | Elektromagnetisk induktion | `topic/induction` | 10 | 🟡 venter på 10 |

**Parallelt:** termodynamikken (2–4), gravitation (5) og elektromagnetismen (6–11) er uafhængige
spor, så tre personer kan arbejde samtidig. "Venter på" betyder, at emnet genbruger størrelser fra
det forrige; man kan godt starte og tilpasse id'erne, når det forrige er merget.

**Andre issues:** flere eksamensopgaver til emne 1 (lokalt) og oprydning i det gamle skelet.

**Hvordan:** se [CONTRIBUTING.md](CONTRIBUTING.md) og [AGENTS.md](AGENTS.md).
