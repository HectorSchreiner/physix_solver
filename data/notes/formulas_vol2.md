# Formulas – 10060 Physics, fall syllabus (University Physics Vol. 2 + gravitation)

**Sources:** the fall 2026 lecture slides from DTU Learn, saved in `data/notes/slides/`. There are four parallel tracks with the same syllabus:

| Code | Track | Lecturer | Notes |
|---|---|---|---|
| **[M]** | `Monday_Fall/E26__NN__*.pdf` | Alexander S. Thrysøe (deck 12: Søren B. Korsholm) | Every deck ends with a "Ligninger" summary slide. Deck 13 is a repetition of the whole course. |
| **[Tu]** | `Tuesday_Fall/*.pdf` | various | Has extra examples, for example tides and the heat‑pump theme. |
| **[W]** | `Wednesday_Fall/*` | – | Mostly handwritten; formulas are the same as [M]. |
| **[Th]** | `Thursday_Fall_Lecture_NN/*` | Bjarke S. Jessen | Has "Opsummering"/"Formler" slides. Uses **positive** $Q_c$ (see §4). |
| **[T5]** | `Topic_Thermodynamics_5/*` | – | Sustainable theme: heat pumps, COP from a ph‑diagram. |

A reference such as [M03 p36] means Monday deck 03, PDF page 36.

**Conventions:** g = 9.82 m/s². Temperatures go in **kelvin** in every gas, engine and entropy formula. $k = \dfrac{1}{4\pi\varepsilon_0} = 8.99\cdot10^9\ \mathrm{N\,m^2/C^2}$, $\mu_0 = 4\pi\cdot10^{-7}\ \mathrm{T\,m/A}$, $\sigma = 5.67\cdot10^{-8}\ \mathrm{W\,m^{-2}K^{-4}}$, $k_B = 1.38\cdot10^{-23}$ J/K, $R = 8.314$ J/(mol K), $N_A = 6.022\cdot10^{23}$ mol⁻¹, $e = 1.602\cdot10^{-19}$ C.

The syllabus does **not** cover these Vol. 2 chapters: Ch 6 Gauss's law, Ch 8 capacitance, Ch 14 inductance, Ch 15 AC circuits, Ch 16 EM waves. Of Ch 10 it covers only §10.1 (EMF). No slide shows Kirchhoff's rules or series/parallel resistors.

---

## 1. Temperature and heat (Vol. 2 Ch 1) – [M01 p7–40], [M13 p28–29], [Th05 p63]

| Formula | Name | Use it when … |
|---|---|---|
| $T_K = T_C + 273.15$ | Kelvin ↔ Celsius | always: gas, engine and entropy formulas need K. A *difference* ΔT is the same in °C and K. |
| Zeroth law: A~C and B~C ⇒ A~B | thermal equilibrium | conceptual questions about thermometers |
| $\Delta L = \alpha L \Delta T$ | linear thermal expansion | rods, rails, gaps |
| $\Delta A = 2\alpha A \Delta T$ | area expansion | plates, holes (a hole grows like the material) |
| $\Delta V = \beta V \Delta T$, $\beta \approx 3\alpha$ | volume expansion | liquids, solids |
| $Q = mc\Delta T = nC\Delta T$ | heat, no phase change | heating/cooling within one phase |
| $Q = \pm mL$ ($L_f$ melting, $L_v$ evaporation) | latent heat | at a phase change T stays constant |
| $\sum Q = 0$, i.e. $Q_\text{hot} + Q_\text{cold} = 0$ | calorimetry | mixing; the final temperature of an isolated system. Check whether ice melts fully. |
| $P = \dfrac{dQ}{dt}$ | heat transfer rate | – |
| $P = \dfrac{kA(T_h - T_c)}{d}$ | conduction | walls, windows, rods (k = thermal conductivity, d = thickness) |
| $P_\text{net} = \sigma e A (T_2^4 - T_1^4)$ | radiation (Stefan–Boltzmann) | body ↔ surroundings; e = emissivity. Use kelvin. |
| convection | – | no formula in the course ("kompliceret") |

Tables on the slides: α and β [M01 p14]; c [M01 p19] (water 4186, Al 897 J/(kg·K)); latent heats [M01 p26] (water: $L_f$ = 334 kJ/kg, $L_v$ = 2260 kJ/kg).

## 2. Kinetic theory of gases (Vol. 2 Ch 2) – [M02 p38–39], [M13 p30], [Tu L2 p23]

| Formula | Name | Use it when … |
|---|---|---|
| $pV = nRT = Nk_BT$ | ideal gas law | p in Pa, V in m³, T in K; $R = N_A k_B$ |
| $\dfrac{p_1V_1}{T_1} = \dfrac{p_2V_2}{T_2}$ | combined gas law | closed gas (constant n) between two states |
| $\left[p + a\left(\tfrac{n}{V}\right)^2\right](V - nb) = nRT$ | van der Waals | real gas (rarely needed) |
| $pV = \tfrac13 N m \overline{v^2}$ | pressure from molecular motion | derivations |
| $\bar K = \tfrac12 m\overline{v^2} = \tfrac32 k_BT$ | average translational kinetic energy | "temperature = molecular motion"; independent of the gas type |
| $E_\text{int} = \tfrac32 Nk_BT = \tfrac32 nRT$ | internal energy, **monatomic** | in general $E_\text{int} = \tfrac d2 nRT$ |
| $v_\text{rms} = \sqrt{\dfrac{3k_BT}{m}} = \sqrt{\dfrac{3RT}{M}}$ | rms speed | M = molar mass in **kg/mol** |
| $\bar v = \sqrt{\dfrac{8k_BT}{\pi m}} = \sqrt{\dfrac{8RT}{\pi M}}$ | mean speed | – |
| $v_p = \sqrt{\dfrac{2k_BT}{m}} = \sqrt{\dfrac{2RT}{M}}$ | most probable speed | ordering: $v_p < \bar v < v_\text{rms}$ |
| $f(v) = \dfrac{4}{\sqrt\pi}\left(\dfrac{m}{2k_BT}\right)^{3/2} v^2 e^{-mv^2/2k_BT}$ | Maxwell–Boltzmann distribution | shape questions: higher T ⇒ flatter and shifted right |
| $\lambda = \dfrac{V}{4\sqrt2\pi r^2 N} = \dfrac{k_BT}{4\sqrt2\pi r^2 p}$ | mean free path | r = molecular radius |
| $\tau = \dfrac{k_BT}{4\sqrt2\pi r^2 p\, v_\text{rms}}$ | mean free time | – |
| $Q = nC_V\Delta T$ | heat at constant volume | – |
| $C_V = \tfrac d2 R$ | molar heat capacity (equipartition) | d = 3 for monatomic, 5 for diatomic (room temperature), 6 for polyatomic/solid |

## 3. First law of thermodynamics (Vol. 2 Ch 3) – [M03 p18–36, p45], [M13 p31–32], [Th05 p63]

**Sign convention ([M], book):** W = work done **by** the gas; Q > 0 when heat flows **into** the gas. Some texts write ΔU = Q + W, where W is the work done *on* the system [M03 p18].

| Formula | Name | Use it when … |
|---|---|---|
| $\Delta E_\text{int} = Q - W$ | first law | every process |
| $W = \displaystyle\int_{V_1}^{V_2} p\,dV$ | work = area under the curve in a pV‑diagram | the sign follows the direction (expansion: W > 0) |
| $\Delta E_\text{int} = nC_V\Delta T$ | ideal gas, **any** process | E depends only on T, not on the path |
| $C_p = C_V + R$ | Mayer's relation | – |
| $\gamma = \dfrac{C_p}{C_V} = 1 + \dfrac2d$ | heat capacity ratio | monatomic 5/3, diatomic 7/5 = 1.4 |
| cyclic process: $\Delta E = 0 \Rightarrow Q_\text{net} = W_\text{net}$ | – | cycles: W = the enclosed area |

**The four processes** [M03 p36], [M13 p32]:

| Process | Constant | W | Q | ΔE_int |
|---|---|---|---|---|
| Isobaric | p | $p(V_2 - V_1) = nR\Delta T$ | $nC_p\Delta T$ | $nC_V\Delta T$ |
| Isochoric | V | 0 | $nC_V\Delta T$ | $Q$ |
| Isothermal | T | $nRT\ln\dfrac{V_2}{V_1} = nRT\ln\dfrac{p_1}{p_2}$ | $= W$ | 0 |
| Adiabatic | – (Q = 0) | $nC_V(T_1 - T_2) = \dfrac{p_1V_1 - p_2V_2}{\gamma - 1}$ | 0 | $-W$ |

Adiabatic relations [M03 p35, p40]: $pV^\gamma = \text{const}$, $TV^{\gamma-1} = \text{const}$, so $p_2 = p_1\left(\tfrac{V_1}{V_2}\right)^\gamma$ and $T_2 = T_1\left(\tfrac{V_1}{V_2}\right)^{\gamma-1}$ (example: an engine cylinder with γ = 1.4).

## 4. Second law – engines, refrigerators, heat pumps, entropy (Vol. 2 Ch 4) – [M04 p20–52], [M13 p33–34], [Th04 p47], [Th05 p64], [T5]

> ⚠️ **Sign convention differs between the tracks.**
> [M] (Monday, book style): $Q_C < 0$ is signed, $W = Q_H + Q_C$, $e = 1 + Q_C/Q_H$.
> [Th] (Thursday): $Q_h$, $Q_c$ and $W$ are all **positive** numbers, $W = Q_h - Q_c$, $e = 1 - Q_c/Q_h$.
> The exam options usually use magnitudes, so the [Th] form is the safest.

| Formula (magnitudes) | Name | Use it when … |
|---|---|---|
| $W = Q_h - Q_c$ | energy balance per cycle | all machines |
| $e = \dfrac{W}{Q_h} = 1 - \dfrac{Q_c}{Q_h}$ | efficiency of a heat engine | $e < 1$ (the engine statement of the 2nd law) |
| $K_R = \dfrac{Q_c}{W}$ | refrigerator COP | refrigerator, freezer, air conditioning |
| $K_P = \dfrac{Q_h}{W} = K_R + 1$ | heat pump COP | heating; $K < \infty$ (the refrigerator statement of the 2nd law) |
| $e_\text{Carnot} = 1 - \dfrac{T_c}{T_h}$ | Carnot efficiency | the **maximum** for any engine between $T_h$ and $T_c$ |
| $K_{R,\text{Carnot}} = \dfrac{T_c}{T_h - T_c}$ | Carnot refrigerator | maximum COP |
| $K_{P,\text{Carnot}} = \dfrac{T_h}{T_h - T_c}$ | Carnot heat pump | a small ΔT gives a large K |
| Carnot cycle: $Q_h = nRT_h\ln\dfrac{V_N}{V_M}$, $Q_c = nRT_c\ln\dfrac{V_O}{V_P}$, adiabats $T_hV_N^{\gamma-1} = T_cV_O^{\gamma-1}$ | Carnot cycle (2 isotherms + 2 adiabats) | derivations, pV-diagram questions [M04 p30–31] |
| $\Delta S = \dfrac{Q}{T}$ | entropy, isothermal/reversible | phase change: $\Delta S = mL/T$ |
| $\Delta S = \displaystyle\int \dfrac{dQ}{T}$ | entropy, general | heating: $\Delta S = mc\ln\dfrac{T_2}{T_1}$ [Th05 p64], [M04 p39] |
| $\Delta S = nR\ln\dfrac{V_b}{V_a}$ | free expansion of an ideal gas | irreversible; compute it along a reversible isotherm [M04 p41] |
| $\Delta S_\text{universe} \ge 0$ | second law | = 0 only for reversible processes; reservoir: $\Delta S = \mp Q/T_\text{res}$ |
| ph‑diagram per kg: $Q_c = h_1 - h_4$, $W = h_2 - h_1$, $Q_h = h_2 - h_3$; $K_P = \dfrac{Q_h}{W} = \dfrac{-\Delta h_{2\to3}}{\Delta h_{1\to2}}$ | real heat pump | read enthalpies off a refrigerant diagram [T5 p25–27], [Th05 p64] |
| $h = E_\text{int} + pV$ | enthalpy | [T5 p22] |
| $\text{SCOP} = \dfrac{\text{yearly heat}}{\text{yearly electricity}}$ | seasonal COP | [Th05 p64] |
| $K_{P,\text{real}} < \dfrac{T_h}{T_h - T_c}$ | real vs. ideal | example: real ≈ 3.3–3.8, Carnot ≈ 6.8 at −10 °C → 35 °C [T5 p16, p27–28] |

## 5. Gravitation (Vol. 1 Ch 13, taught in the fall) – [M06 p38], [M13 p36], [Th06 p57]

| Formula | Name | Use it when … |
|---|---|---|
| $\vec F_{12} = G\dfrac{m_1m_2}{r^2}\hat r_{12}$ | Newton's law of gravitation | r is measured from **centre to centre** |
| $g = G\dfrac{M}{r^2}$ | gravitational acceleration | at the surface: r = R; at height h: r = R + h |
| $U = -\dfrac{GMm}{r}$ | potential energy (zero at infinity) | far from the surface (not mgh) |
| $\tfrac12mv_1^2 - \dfrac{GMm}{r_1} = \tfrac12mv_2^2 - \dfrac{GMm}{r_2}$ | energy conservation | launches, falls from great heights |
| $v_\text{esc} = \sqrt{\dfrac{2GM}{R}}$ | escape velocity | E = 0 is the limit |
| $R_S = \dfrac{2GM}{c^2}$ | Schwarzschild radius | black hole [M13 p36] |
| $v_\text{orbit} = \sqrt{\dfrac{GM}{r}}$ | circular orbit speed | from $GMm/r^2 = mv^2/r$ |
| $T = 2\pi\sqrt{\dfrac{r^3}{GM}}$ | orbital period | satellites, geostationary orbit (T = 24 h) |
| $E = K + U = -\dfrac{GMm}{2r}$ | energy in a circular orbit | changing orbit: ΔE is the work needed |
| $T^2 = \dfrac{4\pi^2}{GM}a^3$ | Kepler's 3rd law | ellipse: a = semi-major axis |
| $\dfrac{\alpha}{r} = 1 + e\cos\theta$ | conic sections | orbit shape: e = eccentricity |
| $r_p v_p = r_a v_a$ | angular momentum, ellipse | speed at perihelion vs. aphelion [Th06 p57] |
| tides: $\Delta g \approx$ difference in the Moon's g between the near side, the centre and the far side | tidal field | qualitative only [Tu L6 p37–39] |

## 6. Electric charges and fields (Vol. 2 Ch 5) – [M07 p34], [M13 p38]

| Formula | Name | Use it when … |
|---|---|---|
| $\vec F_{12} = \dfrac{1}{4\pi\varepsilon_0}\dfrac{q_1q_2}{r_{12}^2}\hat r_{12}$ | Coulomb's law | two point charges |
| $\vec F = \dfrac{Q}{4\pi\varepsilon_0}\displaystyle\sum_i \dfrac{q_i}{r_i^2}\hat r_i$ | superposition | add forces as **vectors** (by components) |
| $\vec F = Q\vec E$ | force in a field | a negative charge feels a force opposite to $\vec E$ |
| $\vec E(P) = \dfrac{1}{4\pi\varepsilon_0}\displaystyle\sum_i\dfrac{q_i}{r_i^2}\hat r_i$ | field from point charges | $E = kQ/r^2$ |
| $\vec E(z) = \dfrac{1}{4\pi\varepsilon_0}\dfrac{2\lambda}{z}\hat k$ | infinite line | λ = charge per length |
| $\vec E = \dfrac{\sigma}{2\varepsilon_0}\hat k$ | infinite plane | constant field ⇒ constant acceleration ⇒ projectile motion [M08 p7–8] |

## 7. Electric potential (Vol. 2 Ch 7) – [M08 p10–25], [M13 p38]

| Formula | Name | Use it when … |
|---|---|---|
| $U(r) = k\dfrac{qQ}{r} = \dfrac{1}{4\pi\varepsilon_0}\dfrac{qQ}{r}$ | potential energy of two charges | the sign matters: like charges give U > 0 |
| $W_{12\ldots N} = \dfrac k2\displaystyle\sum_i\sum_{j\ne i}\dfrac{q_iq_j}{r_{ij}}$ | assembling a system of charges | = the sum over all **pairs** |
| $V = \dfrac{U}{q} = \dfrac{1}{4\pi\varepsilon_0}\dfrac{Q}{r}$ | potential of a point charge | a scalar, so just add: $V = \sum kq_i/r_i$ |
| $V = \dfrac{1}{4\pi\varepsilon_0}\displaystyle\int\dfrac{dq}{r}$, $dq = \lambda\,dl,\ \sigma\,dA,\ \rho\,dV$ | continuous distribution | – |
| $\Delta U = q\Delta V$ | voltage ↔ energy | accelerating a charge: $\tfrac12mv^2 = |q|\Delta V$; units 1 V = 1 J/C |
| $\vec E = -\nabla V$, i.e. $E_x = -\dfrac{dV}{dx}$ | field from potential | E points toward falling V; uniform field: $V = Ed$ |
| units: $[E] = \mathrm{N/C} = \mathrm{V/m}$, $[V] = \mathrm{J/C}$ | – | [M08 p13] |

## 8. Current and resistance (Vol. 2 Ch 9) – [M08 p26–31, p44], [M13 p39]

| Formula | Name | Use it when … |
|---|---|---|
| $I = \dfrac{dQ}{dt}$, $I_\text{ave} = \dfrac{\Delta Q}{\Delta t}$ | current | 1 A = 1 C/s; number of electrons $= Q/e$ |
| $v_d = \dfrac{I}{nqA}$ | drift velocity | n = charge carriers per m³ (very slow, about mm/s) |
| $J = \dfrac IA = nqv_d$, $I = \displaystyle\iint\vec J\cdot d\vec A$ | current density | – |
| $\vec J = \sigma\vec E$, $\rho = \dfrac1\sigma = \dfrac EJ$ | resistivity/conductivity | material property |
| $R = \rho\dfrac LA$ | resistance of a wire | longer means more R; thicker means less R |
| $\rho = \rho_0[1 + \alpha(T - T_0)]$, $R = R_0(1 + \alpha\Delta T)$ | temperature dependence | – |
| $R = \dfrac VI$, $V = IR$ | Ohm's law | – |
| $P = IV = I^2R = \dfrac{V^2}{R}$ | power | choose the form whose quantity is constant |

## 9. DC circuits (Vol. 2 Ch 10, only §10.1) – [M11 p22–25], [M13 p45]

| Formula | Name | Use it when … |
|---|---|---|
| $\varepsilon = \dfrac Wq$ | electromotive force (emf) | the battery's "pump work" per charge; equals the measured voltage with no current |

(Series/parallel and Kirchhoff are not on any fall slide. Add them from the book only if the exams need them.)

## 10. Magnetic forces and fields (Vol. 2 Ch 11) – [M09 p42–43], [M10 p38], [M13 p40]

| Formula | Name | Use it when … |
|---|---|---|
| $\vec F = q\vec v\times\vec B$, $F = qvB\sin\theta$ | Lorentz force | right-hand rule; F ⟂ v, so the force does no work |
| $r = \dfrac{mv}{qB}$ | radius of a circular path | – |
| $T = \dfrac{2\pi m}{qB}$ | cyclotron period | independent of v |
| $v_\text{max} = \dfrac{qBR}{m}$ | maximum speed in a cyclotron | R = dee radius |
| $v_d = \dfrac EB$ | velocity selector (crossed E and B) | undeflected when $qE = qvB$ |
| $\dfrac qm = \dfrac{E}{BB_0R}$ | mass spectrometer | – |
| $V = \dfrac{IBl}{neA} = Blv_d$ | Hall voltage | sign of the carriers, n |
| $\vec F = I\vec l\times\vec B$ | force on a current-carrying wire | $F = IlB\sin\theta$ |
| $\vec\mu = NIA\hat n$ | magnetic dipole moment | loop, coil |
| $\vec\tau = \vec\mu\times\vec B$ | torque on a loop | motors [M12 p24–35]; $\tau = NIAB\sin\theta$ |
| $U = -\vec\mu\cdot\vec B$ | dipole energy | work to rotate: $W = \Delta U$ (180° turn: $2\mu B$) [M13 p42–43] |

## 11. Sources of magnetic fields (Vol. 2 Ch 12) – [M10 p38], [M11 p37], [M13 p41, p44]

| Formula | Name | Use it when … |
|---|---|---|
| $\mu_0 = 4\pi\cdot10^{-7}$ T·m/A | permeability of free space | – |
| $dB = \dfrac{\mu_0}{4\pi}\dfrac{I\,dl\sin\theta}{r^2}$, $\vec B = \dfrac{\mu_0}{4\pi}\displaystyle\int\dfrac{I\,d\vec l\times\hat r}{r^2}$ | Biot–Savart | segments, arcs |
| $B = \dfrac{\mu_0I}{2\pi R}$ | long straight wire | right-hand rule (thumb = I) |
| $\dfrac Fl = \dfrac{\mu_0I_1I_2}{2\pi r}$ | force between parallel wires | same direction: attract; opposite: repel |
| $B = \dfrac{\mu_0I}{2R}$ | centre of a circular loop | N turns: multiply by N |
| $B = \dfrac{\mu_0I}{2}\dfrac{R^2}{(R^2 + y^2)^{3/2}}$ | on the axis of a loop | [M13 p41] |
| $B = \mu_0 nI = \mu_0\dfrac NL I$ | inside a long solenoid | n = turns per length |
| $B = \dfrac{\mu_0NI}{2\pi r}$ | toroid | – |
| $\mu = (1 + \chi)\mu_0$, $B = \mu nI$ | solenoid with a core | χ > 0 paramagnetic, χ < 0 diamagnetic, χ ≫ 0 ferromagnetic |

## 12. Electromagnetic induction (Vol. 2 Ch 13) – [M11 p26–37], [M12 p4–19], [M13 p45]

| Formula | Name | Use it when … |
|---|---|---|
| $\Phi_m = \displaystyle\int_S\vec B\cdot\hat n\,dA = BA\cos\theta$ | magnetic flux | 1 Wb = 1 T·m²; θ is the angle between B and the **normal** |
| $\varepsilon = -N\dfrac{d\Phi_m}{dt}$ | Faraday's law | the flux changes through B, A or θ (three ways [M12 p12–19]) |
| $I = \dfrac{\varepsilon}{R}$ | induced current | – |
| Lenz's law | direction | the induced current opposes the **change** in flux |
| $\varepsilon = Blv$, $I = \dfrac{Blv}{R}$ | motional emf (sliding rod) | $\Phi = Blx$ [M12 p14–15] |
| $\varepsilon = \dfrac{B r^2\omega}{2}$ | rotating rod / disc | [M12 p16–18]; power $P = \dfrac{B^2r^4\omega^2}{4R}$ |
| $\varepsilon = \oint\vec E\cdot d\vec l = -\dfrac{d\Phi}{dt}$ | induced electric field | circular symmetry: $E = \dfrac{\varepsilon}{2\pi r}$ [M12 p8–11] |
| $\varepsilon = NBA\omega\sin\omega t$ | AC generator (rotating coil) | follows from $\Phi = BA\cos\omega t$ (book eq. 13.x; the slides only show the flux) |

---

## Summary of traps

- **Kelvin:** gas laws, Carnot, entropy and radiation all fail in °C.
- **Sign of $Q_c$:** [M] uses a signed value, [Th] uses a magnitude. Check which form the options use.
- **COP:** a refrigerator uses $Q_c/W$, a heat pump uses $Q_h/W$, and $K_P = K_R + 1$.
- **Molar mass in kg/mol** in $v_\text{rms}$.
- **$E_\text{int} = nC_V\Delta T$** holds for every process on an ideal gas, also an isobaric one.
- **Gravitation:** r is measured from the centre; use $U = -GMm/r$ far from the surface.
- **Potential is a scalar** (just add the numbers), while field and force are vectors.
- **Flux angle:** measured to the normal, not to the surface.
