# Physix

Et offline studieværktøj til DTU-kurset **10060 Fysik (PF)**, efterårspensum: termodynamik,
gravitation og elektromagnetisme (*University Physics* Vol. 2). Det virker uden internet, så det kan
bruges til eksamen.

For hvert emne får du:

- **Formler** i en liste med forklaring, symboler med enheder, *brug den når* og fremgangsmåde.
- **Interaktive eksempler**: ret tallene og materialet direkte i teksten, og svaret regnes om.
- **Opgave-solver**: skriv det, opgaven giver (`1,5 kW`, `20 C`, `dT = 85 °C`, `K_R = 2,5`), og få alt
  det, der kan regnes ud, plus hints til hvad der mangler og advarsler ved enhedsfejl.
- **Konverter** og **fuzzy search** (Shift to gange) på tværs af alle formler.
- **Eksamensopgaver** med rettelse (kun lokalt – se nedenfor).

Brugerfladen er bygget som JetBrains' mørke tema og kan betjenes med tastaturet.

## Status

| # | Emne | Status |
|---|---|---|
| 1 | Temperatur og varme | ✅ færdigt – referencen for de andre emner |
| 2–11 | Resten af efterårspensum | se [ROADMAP.md](ROADMAP.md) og issues |

## Kør appen

```bash
uv sync
(cd frontend && npm install && npm run build)
uv run physix --port 8765      # åbn http://127.0.0.1:8765
```

### Som skrivebords-app (Tauri)

Et eget vindue, der åbner på Fil-menuen som Word. Serveren er pakket ind i appen, så den virker uden internet.

```bash
nix develop --command scripts/build_desktop.sh             # installationsfiler i desktop/src-tauri/target/release/bundle/
nix develop --command scripts/build_desktop.sh --install   # …og installér til din bruger (menupunktet "Physix")
```

Eksamensopgaverne (ophavsret) pakkes ikke med. Appen læser dem fra `~/.local/share/physix/exercises/<emne>.exercises.yaml`.

## Vil du hjælpe?

Projektet bygges ét emne ad gangen, og hvert emne er et issue med en konkret, guidet plan.
Læs [CONTRIBUTING.md](CONTRIBUTING.md) – den forklarer, hvordan du tager et issue og lader din egen
kodeagent (fx Claude Code) bygge det efter [AGENTS.md](AGENTS.md).

**Ophavsret:** DTU's eksamenssæt, facitlister og slides er ikke i repoet og må ikke committes.
Hent dem selv fra DTU Learn; se CONTRIBUTING.md.

## Screenshots
![Emnet Temperatur og varme i Physix](image.png)
