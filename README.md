# Physix

Offline studieværktøj til DTU-kurset **10060 Fysik**, efterårspensum. Virker uden internet – også til eksamen.

![Opgave med fastgjort formel og PDF'en ved siden af](docs/screenshots/opgave.png)

- **Opgaver** – åbn et eksamenssæt (PDF) eller lav en tom eksamen, og regn opgaverne side om side med PDF'en.
- **Formler** – hver formel med symboler, "brug den når", fremgangsmåde og et eksempel, du kan rette tallene i.
- **Værktøjer** – tabeller pr. emne. Opgave-solveren regner alt ud, der kan regnes, ud fra det, opgaven giver.

![Formelside](docs/screenshots/formel.png)

![Værktøjer pr. emne](docs/screenshots/vaerktoejer.png)

## Installation

**Desktop-app (Linux, med Nix):**

```bash
nix develop --command scripts/build_desktop.sh --install
```

Åbn derefter **Physix** fra app-menuen.

**I browseren** (kræver [uv](https://docs.astral.sh/uv/) og Node.js):

```bash
uv sync
(cd frontend && npm install && npm run build)
uv run physix --port 8765
```

Åbn http://127.0.0.1:8765.

## Bidrag

Se [CONTRIBUTING.md](CONTRIBUTING.md). DTU's eksamenssæt og slides må ikke committes.
