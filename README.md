# Physix Solver

Offline exam helper for the DTU physics exams (10018 Physics 1 and 10060 Physics PF):

- **Categories**: kinematics, Newton's laws, circular motion, energy, momentum, rotation, oscillations, gravitation, fluids, data analysis and thermodynamics. Each has a theory page, a formula sheet and step-by-step solvers.
- **55 deterministic solvers** (SymPy/NumPy/SciPy). Inputs accept units, results show every step, and the result is matched to the multiple-choice options automatically.
- **Equation solver**: combine formulas from the sheet or type your own, then solve symbolically or numerically.
- **All 7 old exam sets** (107 questions), each with the original page, an answer and an explanation. Linked questions can be solved with one click.

Everything runs locally with no internet connection.

## Run
```bash
uv sync
(cd frontend && npm install && npm run build)
uv run physix            # open http://127.0.0.1:8000
```

## Develop
```bash
uv run pytest -q         # includes every linked exam question
uv run physix-verify --verbose  # per-question verification report
```
See `AGENTS.md` for the architecture and `.claude/skills/` for the agent workflows.

## Screenshots
![alt text](image.png)
