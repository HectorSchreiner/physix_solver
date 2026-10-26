## Key ideas
- Ideal gas $pV = nRT$ ($R = 8.314$). Monatomic $C_V = \tfrac32R$, diatomic $C_V = \tfrac52R$, $C_p = C_V + R$, $\gamma = C_p/C_V$.
- First law $\Delta U = Q - W$ (W is the work **by** the gas), with $\Delta U = nC_V\Delta T$ for **every** process.

| Process | W by gas | Q | ΔS |
|---|---|---|---|
| isochoric | 0 | $nC_V\Delta T$ | $nC_V\ln(T_2/T_1)$ |
| isobaric | $p\Delta V$ | $nC_p\Delta T$ | $nC_p\ln(T_2/T_1)$ |
| isothermal | $nRT\ln(V_2/V_1)$ | $=W$ | $nR\ln(V_2/V_1)$ |
| adiabatic | $-\Delta U$ | 0 | 0 |

- Adiabat: $pV^\gamma$ and $TV^{\gamma-1}$ are constant. In a pV diagram it is steeper than an isotherm.
- Entropy is a state function: $\Delta S = nC_V\ln(T_2/T_1) + nR\ln(V_2/V_1)$ for any path.
- Engine efficiency $\eta = W_{net}/Q_{in}$, with the Carnot limit $1 - T_C/T_H$.
- Conduction $H = kA\Delta T/L$. Layers in series add their resistances $L/(kA)$.

## Typical traps
- Convert to kelvin and m³ ($1\ \mathrm L = 10^{-3}\ \mathrm{m^3}$, $1\ \mathrm{atm} = 101325\ \mathrm{Pa}$).
- In a T–S diagram, horizontal or vertical lines at constant S are adiabats, and entropy increasing means heat in.
- The **Process chain** solver accepts "back to state a" to close a cycle.
