# Formulas, use cases and simulation ideas – 10060 Physics (spring syllabus)

**Sources** (both in `data/notes/`):

- *Fysik (PG) formelsamling til forårspensum.pdf*: the TA formula collection for 10060, 36 pages. In this document it is called **[FS]**.
- *Pensumgennemgang Forårsgennemgang.pdf*: the TA syllabus review slides from 28‑11‑2026, 115 pages. It includes worked exam examples, the "naturlige skalaer" (natural scales) section and the error‑propagation summary. In this document it is called **[PG]**.

**Conventions used here:** formulas are written in KaTeX, as on the theory pages. g = 9.82 m/s² (the DTU convention). Exam references use the bank ids (`2026-06/q4`):

| Name in the notes | Bank id | Note |
|---|---|---|
| S25 | `2025-06` | in the bank |
| S26 | `2026-06` | in the bank |
| V25 | – | winter 2025, **not in the bank yet** |
| 2024‑12 | – | not in the bank yet |
| 2019‑08 | – | not in the bank yet |

The slide deck explicitly leaves out three topics: experimental practice, numerical simulations and flywheels.

---

## Part 1 – Formulas and when to use them

### 1. 1‑D kinematics (constant acceleration)

| Formula | Danish name | Use it when … |
|---|---|---|
| $v = \dfrac{dx}{dt}$, $a = \dfrac{dv}{dt}$ | hastighed, acceleration | you read slopes off x–t or v–t graphs |
| $\Delta x = \int_{t_1}^{t_2} v(t)\,dt$ | forskydning | you need the area under a v–t graph (displacement, "furthest from start") |
| $v(t) = v_0 + a t$ | hastighedsfunktion | **no $x$** in the problem |
| $\bar v = \dfrac{v_0 + v}{2}$, $\Delta x = \bar v\, t$ | gennemsnitshastighed | **no $a$** (valid only for constant $a$) |
| $x(t) = x_0 + v_0 t + \tfrac12 a t^2$ | stedfunktion | **no final $v$** |
| $v^2 = v_0^2 + 2a(x - x_0)$ | tidsuafhængig | **no $t$** (braking distance, runway length) |

**Traps**

- $x$, $v$ and $a$ are vectors. Two velocities can have the same speed ($|\vec v_1| = |\vec v_2|$) and still differ ($\vec v_1 \ne \vec v_2$).
- Speed $|v|$ has a V‑shaped kink where $v$ changes sign. Velocity does not.
- $\bar v = (v_0+v)/2$ only holds for constant acceleration. Bank question `2017-05/q2` tests exactly this.

**Exam examples in [PG]**

- `2025-06/q6` (diving bird): pick the $a_y(t)$ graph. Sketch $y(t)$, differentiate it into $v_y$, then into $a_y$. The answer has a negative lobe followed by a positive lobe (answer C).
- V25 q7 (Airbus takeoff): $a = F/m = 400\text{ kN}/242\text{ t}$, then $\Delta x = v^2/2a \approx 1830$ m.

### 2. 2‑D kinematics and projectile motion

The motion in x and in y is independent: $a_x = 0$ and $a_y = -g$.

| Formula | Use it when … |
|---|---|
| $v_{0x} = v_0\cos\alpha_0$, $v_{0y} = v_0\sin\alpha_0$ | splitting the launch velocity into components |
| $x(t) = x_0 + v_{0x} t$ | horizontal position (constant velocity) |
| $y(t) = y_0 + v_{0y} t - \tfrac12 g t^2$ | vertical position |
| $t_{top} = v_{0y}/g$ | time to the apex ($v_y = 0$) |
| $h = y_0 + \dfrac{v_{0y}^2}{2g} = y_0 + \dfrac{v_0^2\sin^2\alpha_0}{2g}$ | maximum height |
| $t_{flight} = \dfrac{v_{0y} + \sqrt{v_{0y}^2 + 2 g y_0}}{g}$ | time to reach $y = 0$ from height $y_0$ |
| $R = \dfrac{2 v_{0x} v_{0y}}{g} = \dfrac{v_0^2 \sin 2\alpha_0}{g}$ | range, **only when the start and end heights are equal** |

**Symmetry trick from [PG]:** the trajectory is a parabola that is symmetric about the apex. A horizontal shot from height $h$ is therefore the second half of a symmetric throw.

- `2026-06/q4` (archer): use $h = v_{0y}^2/2g$ and $L = v_0 v_{0y}/g$, which give $v_0 = \sqrt{gL^2/2h}$ (answer D).

### 3. Uniform and non‑uniform circular motion

| Formula | Use it when … |
|---|---|
| $a_c = \dfrac{v^2}{R} = \omega^2 R$ | centripetal acceleration. It always points to the centre. |
| $a_t = \dfrac{d\lvert\vec v\rvert}{dt} = \alpha R$ | the speed changes (braking or accelerating in a curve) |
| $\vec a = \vec a_c + \vec a_t$, $a = \sqrt{a_c^2 + a_t^2}$ | finding the total acceleration vector ("which arrow?" questions) |
| $\omega = \dfrac{d\theta}{dt} = \dfrac{v}{R}$, $T = \dfrac{2\pi}{\omega}$ | rpm ↔ rad/s ↔ period |
| $F_c = m\dfrac{v^2}{R} = m R\omega^2$ | the required net inward force (friction, tension, normal force …) |

**Exam examples in [PG]**

- `2026-06/q5` (braking in a curve): $\vec a$ is the sum of $\vec a_c$ (inward) and $\vec a_t$ (opposite to $\vec v$). The answer is arrow E.
- `2025-06/q7` (centrifuge): $\omega = 10000\cdot 2\pi/60$ and $R = a_c/\omega^2 = 8500 g/\omega^2 \approx 7.6$ cm (answer C).
- V25 q3 (average acceleration): $\bar{\vec a} = \Delta\vec v/\Delta t$, so the direction is that of $\vec v_2 - \vec v_1$. Draw $\vec v_2$ followed by $-\vec v_1$; the answer is arrow F.
- 2019‑05 q13, coin on a disc: $m\frac{R}{2}\omega^2 = \mu_s m g$, so $\omega = \sqrt{2\mu_s g/R}$. This is `2019-05/q13` in the bank.

### 4. Forces and Newton's laws

| Formula / rule | Use it when … |
|---|---|
| N1: $\vec F_{res} = \vec 0 \Leftrightarrow \vec a = \vec 0$ | equilibrium (at rest or constant velocity) |
| N2: $\vec F_{res} = m\vec a = \dfrac{d\vec p}{dt}$ | anything that accelerates |
| N3: $\vec F_{AB} = -\vec F_{BA}$ | the pair acts on **different** bodies, so it never cancels within one free‑body diagram |
| $F_g = mg$ (straight down) | weight |
| $N = mg\cos\theta$ on an incline (if no other forces act perpendicular to it) | normal force. It is always perpendicular to the surface. |
| $T = mg$ for a hanging body at rest | tension. It acts along the string, always pulls, and has the same magnitude throughout a massless string. |
| $f_s \le \mu_s N$, $f_{s,max} = \mu_s N$ | static friction is **only as large as needed**, up to the maximum |
| $f_k = \mu_k N$, $\mu_k < \mu_s$ | kinetic friction. It opposes the relative motion. |
| $F_s = -k(x - x_0)$ | Hooke's law. The force points toward the equilibrium point. |

**Free‑body diagram rules from [PG]**

- Choose **one** system.
- Draw **only the external** forces on that system.
- **Never draw the net force** as a separate arrow.

V25 q6 (box pulled horizontally on a rough incline while sliding down): the forces are N, $F_g$, $\vec F$ and kinetic friction pointing up the slope (answers B, E, G, H).

**Exam recipe from [PG]**

1. Sketch the situation with all the given data.
2. Expect to use every piece of given information.
3. Name the unknown.
4. Find the formulas that link the knowns to the unknown.
5. **Convert to SI before inserting numbers.**
6. Check the sign and the magnitude, and check that you answered the question that was asked.

"Unit circle" example: 2020‑05 q11–12, a lamp hung on two strings. Find $T_2/T_1$ and $T_1$ from x/y equilibrium.

### 5. Work, energy and power

| Formula | Danish name | Use it when … |
|---|---|---|
| $W_{AB} = \int_{AB} \vec F\cdot d\vec r$; in 1‑D $W = \int_{x_i}^{x_f} F(x)\,dx$ | arbejde | the force varies (area under an F–x graph) |
| $W = \vec F\cdot\vec d = Fd\cos\theta$ | | a constant force |
| sign of W: $+$ along the motion, $-$ against it, $0$ perpendicular | fortegn | friction work is negative; gravity does no work during horizontal motion |
| $W_g = -mg\Delta y$ | | path‑independent |
| $W_s = -\tfrac12 k(x_2^2 - x_1^2)$ | | work done by a spring |
| $K = \tfrac12 m v^2 = \dfrac{p^2}{2m}$ | kinetisk energi | |
| $W_{net} = \Delta K$ | arbejde‑energisætningen | work–energy theorem |
| $U_g = mgh$, $U_s = \tfrac12 k x^2$ | potentiel energi | choose the zero level cleverly |
| $W_{kons} = -\Delta U$ | | conservative forces |
| $E_{mek} = K + U$; $\Delta K + \Delta U = 0$ | mekanisk energibevarelse | no friction or drag |
| $W_{nc} = \Delta E_{mek}$ | ikke‑konservative kræfter | friction, air drag, inelastic impacts |
| $W_{f_k} = -\mu_k N l$ | | friction along a path of length $l$ |
| $\oint \vec F_{kons}\cdot d\vec r = 0$ | | a conservative force does zero work around a closed path |
| $P = \dfrac{dW}{dt} = \vec F\cdot\vec v$; $W = \int P\,dt$; $[P] = \text{J/s} = \text{W}$ | effekt | power |

**[PG] tips:** draw first, then sort the forces into conservative and non‑conservative, then set up the energy balance.

**Exam examples in [PG]**

- `2020-05/q5`: football on a rod, maximum height.
- `2020-05/q6`: football on a 5 m string kicked at 16 m/s. Use energy conservation up to where the string breaks, then continue as a projectile.
- 2019‑08 q5 (ski jumper with air drag, landing with an inelastic impact and then braking by friction over a length L): $W_{air} = mg\left(\dfrac{\mu L}{\cos^2\theta} - h\right) - \tfrac12 m v_0^2$ (answer G). The chain of reasoning is energy 1→2, then momentum‑like loss of $v_y$ in the landing, then friction work.

### 6. Uncertainty and error propagation

| Formula | Danish name | Use it when … |
|---|---|---|
| $\bar x = \frac1n\sum x_i$ | middelværdi | mean |
| $\delta x = \sqrt{\frac{1}{n-1}\sum (x_i - \bar x)^2}$ | standardafvigelse | spread of single measurements (precision) |
| $\delta x/\lvert x\rvert$ | relativ usikkerhed | relative uncertainty |
| $\delta\bar x = \delta x/\sqrt n$ | std. på middelværdien | uncertainty of the mean |
| Sum, independent: $\delta y = \sqrt{\sum \delta x_i^2}$ | uafhængige | e.g. a ruler and a scale |
| Sum, dependent: $\delta y = \sum \delta x_i$ | afhængige | the same measurement is used twice (side² of a table) |
| Product/quotient, independent: $\dfrac{\delta y}{\lvert y\rvert} \approx \sqrt{\sum\left(\dfrac{\delta x_i}{x_i}\right)^2 + \sum\left(\dfrac{\delta z_j}{z_j}\right)^2}$ | | |
| Product/quotient, dependent: $\dfrac{\delta y}{\lvert y\rvert} \approx \sum \dfrac{\delta x_i}{\lvert x_i\rvert} + \sum \dfrac{\delta z_j}{\lvert z_j\rvert}$ | | first‑order Taylor approximation |
| $w = x - x_0$, $\delta w = \delta x$; $z = w/\delta w$ | standard score | compare a measurement with an expected value |
| $w = x - y$, $\delta w = \sqrt{\delta x^2+\delta y^2}$ (independent) or $\delta x + \delta y$ (dependent) | | compare two measurements |

**Interpreting the standard score**

| z | p | Verdict |
|---|---|---|
| $z \le 1$ | $p > 0.32$ | fine |
| $1 < z \le 2$ | $p > 0.05$ | ok |
| $2 < z \le 3$ | $p > 0.0027$ | grey zone |
| $z > 3$ | | reject |

**Concepts**

- **Spread** reflects *precision* and is caused by random errors.
- The deviation of the mean from the true value reflects *accuracy* and is caused by systematic errors.

**Reporting convention**

- The last digit of the value and of the uncertainty sit at the same decimal place.
- Give the uncertainty with **2 significant digits if its first digit is < 4**, otherwise with 1.
- Examples: $0.265 \pm 0.031$ and $15.34 \pm 0.08$ follow the rule. $0.7482 \pm 0.04$ (too many digits in the value) and $0.573 \pm 0.042$ (the uncertainty starts with 4, so 1 digit: $0.57 \pm 0.04$) do not.

**Exam examples in [PG]**

- V25 q4: $R = \rho l/A$ with independent uncertainties of 1 %, 2 % and 2 %, so $\delta R/R = \sqrt{1^2+2^2+2^2}\,\% = 3\,\%$ (answer C).
- V25 q5: three instruments, where A is the reliable one. Compute $\bar x$, $\delta x$ and $z = (\bar x_i - \bar x_A)/\delta\bar x_A$ for each:
  - B has $z \approx 3.3$, so it has a systematic error (answer A).
  - B has a larger systematic error than C (answer C).
  - B has a larger random error than A (answer E).

### 7. Natural scales and dimensional analysis

The material is from [PG] and matches `2024-05/q6`.

- **Model:** $t = f(m, g, h, k)$ for a fall with linear drag $F = kv$, where $[k] = \text{M T}^{-1}$.
- **Dimension matrix:** one row per base dimension (M, L, T) and one column per variable. The entries are the exponents.

  |   | m | g | h | k |
  |---|---|---|---|---|
  | M | 1 | 0 | 0 | 1 |
  | L | 0 | 1 | 1 | 0 |
  | T | 0 | −2 | 0 | −1 |

- **Characteristic mass:** $\mu = m^A g^B h^C k^D$ requires
  - $A + D = 1$
  - $B + C = 0$
  - $-2B - D = 0$

  These are 3 equations in 4 unknowns. Choose one exponent freely and tabulate the alternatives. Length $\lambda$ and time $\tau$ work the same way.
- **Simplest choice:** $\mu = m$, $\lambda = h$, $\tau = m/k$. This gives the dimensionless model
  $$\frac{t}{m/k} = F\!\left(\frac{m^2 g}{h k^2}\right)$$
- **Data collapse:** experiments with different m and h fall on **one curve** when plotted as $t/(m/k)$ against $m^2 g/(hk^2)$.
- **Exam pattern:** for $a = f(m, v, L, g, F)$ the valid natural scales include $\lambda = L$, $\lambda = v^2/g$, $\tau = L/v$ and $\tau = \sqrt{mL/F}$. To check a candidate, verify that its units are m (for a length) or s (for a time).

### 8. Momentum, impulse and collisions

| Formula | Danish term | English term | Use it when … |
|---|---|---|---|
| $\vec p = m\vec v$; $\sum\vec F = \dfrac{d\vec p}{dt}$ | impuls | momentum | |
| $\vec J = \int_{t_1}^{t_2}\vec F\,dt = \Delta\vec p = m\Delta\vec v$; $\Delta\vec p = \vec F_{avg}\Delta t$ | kraftens impuls | impulse | area under an F–t graph, or average force during an impact |
| $\sum\vec p_{before} = \sum\vec p_{after}$ | impulsbevarelse | momentum conservation | constant mass and zero net external force (or a short impact where internal forces dominate) |
| $\vec r_{cm} = \frac1M\sum m_i\vec r_i$ (or $\frac1M\int\vec r\rho\,dV$) | massemidtpunkt | centre of mass | $v_{cm}$ does not change in a collision |
| Explosion: $K_f > K_i$ | eksplosion | explosion | internal (chemical or spring) energy is released |
| Perfectly inelastic: common $v$, $K_f < K_i$ (maximum loss) | fuldstændig uelastisk stød | perfectly inelastic collision | the bodies stick together |
| Elastic: both $p$ and $K$ conserved | elastisk stød | elastic collision | springs, "bounces apart" |

**Exam examples in [PG]**

- `2017-05/q7`: masses $m$ and $4m$ meet head‑on with speed $u$ each and stick together. $v = -\tfrac35 u$ and $K_f/K_i = 9/25$ (answer B).
- `2017-08/q8`: the same setup, but elastic. Solving the two equations gives $v_A = -\tfrac{11}{5}u$ and $v_B = -\tfrac15 u$ (answer A).

### 9. Rotation

**Kinematics** (constant α). Every rotational formula is the analogue of a linear one.

| Rotation | Linear analogue |
|---|---|
| $\omega = \omega_0 + \alpha t$ | $v = v_0 + at$ |
| $\theta = \theta_0 + \omega_0 t + \tfrac12\alpha t^2$ | $x = x_0 + v_0 t + \tfrac12 a t^2$ |
| $\omega^2 = \omega_0^2 + 2\alpha\Delta\theta$ | $v^2 = v_0^2 + 2a\Delta x$ |
| $\Delta\theta = \tfrac12(\omega_0+\omega)t$ | $\Delta x = \tfrac12(v_0+v)t$ |

Links to linear quantities: $s = \theta r$, $v_t = \omega r$, $a_t = \alpha r$, $a_c = \omega^2 r$. Angles are in radians: rad = deg·π/180.

**Moment of inertia**

| Formula | Danish name | Use it when … |
|---|---|---|
| $I = \sum m_i r_i^2$, $I = \int r^2\,dm$ | inertimoment | point masses ($I = mR^2$) and continuous bodies |
| $I = \sum I_j$ | sammensatte legemer | composite bodies. **Subtract** the I of a hole. |
| $I = I_{cm} + Md^2$ | Steiners sætning / parallelakseteoremet | the axis does not pass through the centre of mass |

Standard values:

| Body | Axis | I |
|---|---|---|
| hoop | through centre | $MR^2$ |
| solid disc or cylinder | symmetry axis | $\tfrac12 MR^2$ |
| annular cylinder | symmetry axis | $\tfrac12 M(R_1^2+R_2^2)$ |
| rod | through centre | $\tfrac1{12}ML^2$ |
| rod | through one end | $\tfrac13 ML^2$ |
| solid sphere | | $\tfrac25 MR^2$ |
| thin spherical shell | | $\tfrac23 MR^2$ |
| slab | through centre | $\tfrac1{12}M(a^2+b^2)$ |

**Disc with an off‑centre hole** (worked in [PG]):

- Disc: mass $M$, radius $R_1$. Hole: radius $R_2$, centred at distance $a$ from the disc centre.
- Mass of the removed piece: $M_2 = (R_2/R_1)^2 M$.
- $I = \tfrac12 MR_1^2 - M_2\left(\tfrac12 R_2^2 + a^2\right)$.

**Energy, torque, work and angular momentum**

| Formula | Danish name | Use it when … |
|---|---|---|
| $K_{rot} = \tfrac12 I\omega^2$ | | rotational kinetic energy |
| $K = \tfrac12 M v_{cm}^2 + \tfrac12 I_{cm}\omega^2$ | rulning | rolling bodies |
| $U = mg\,y_{cm}$ | | potential energy uses the height of the centre of mass |
| Rolling without slipping: $v_{cm} = \omega R$ | rulning uden skridning | the contact point has $v = 0$ and the top point has $v = 2v_{cm}$ |
| $\vec\tau = \vec r\times\vec F$, $\lvert\tau\rvert = rF\sin\theta$ | kraftmoment | torque about the pivot. A radial force gives no torque. |
| $\sum\tau = I\alpha$ | Newton 2 for rotation | angular acceleration from torques |
| $W = \int\tau\,d\theta = \Delta K_{rot}$; $W = \tau\Delta\theta$ for constant τ | arbejde | work done by a torque |
| $P = \tau\omega$ | effekt | power |
| $\vec L = \vec r\times m\vec v$ (point mass, $L = mvr\sin\theta$); $\vec L = I\vec\omega$ (rigid body) | impulsmoment | angular momentum |
| $\dfrac{d\vec L}{dt} = \sum\vec\tau_{ext}$; $\sum\tau_{ext} = 0 \Rightarrow L$ conserved | impulsmomentbevarelse | discs coupling, a skater pulling in the arms, a bullet hitting a rod |

**Direction:** ω follows the right‑hand rule. When a body is braking, α is antiparallel to ω.

**Exam examples in [PG]**

- 2024‑12 q12: a disc dropped onto a spinning disc. $I_1\omega_1 = (I_1+I_2)\tfrac35\omega_1$, so $I_2 = \tfrac23 I_1$.
- 2019‑08 q14–15: a rod on a triangular support, pushed down at one end.
  - It starts to rotate when $N_P = 0$, i.e. when $F = mg$.
  - Steiner gives $I = \tfrac7{48}ml^2$ about Q.
  - With $F = 100$ N, $m = 8$ kg and $l = 2$ m, the angular acceleration is $\alpha = 2.2\text{ s}^{-2}$.
- `2020-05/q14`: $\theta = at^3 - bt^2$, so $\alpha = 6at - 2b$. Zero torque means $\alpha = 0$, which happens at $t = b/3a = 2/9$ s (answer D).
- `2019-05/q13`: coin on a disc (see section 3).

### 10. Appendix: trigonometry, vectors and units

- **Trigonometry:** $\sin\theta = \text{opposite}/\text{hypotenuse}$, $\cos\theta = \text{adjacent}/\text{hypotenuse}$, $\tan\theta = \text{opposite}/\text{adjacent} = \sin\theta/\cos\theta$.
- **Dot product:** $\vec A\cdot\vec B = A_xB_x + A_yB_y + A_zB_z = \lvert A\rvert\lvert B\rvert\cos\theta$. This is the "how parallel" factor and gives a scalar.
- **Cross product:** $\lvert\vec A\times\vec B\rvert = \lvert A\rvert\lvert B\rvert\sin\theta$. The result is perpendicular to both vectors, with its direction given by the right‑hand rule.
- **SI base units:** kg, m, s, A, K, mol, cd.
- **Derived units:**
  - N = kg·m·s⁻²
  - J = N·m = kg·m²·s⁻²
  - W = J/s = kg·m²·s⁻³
  - Pa = N/m²
  - C = A·s
  - V = W/A = J/C
  - Hz = s⁻¹

---

## Part 2 – Simulation ideas (not implemented)

These are design notes only. Every idea follows the project's hard rules:

- It runs **offline**: plain canvas or SVG in the React app, with no external libraries loaded at runtime.
- It is **deterministic**: closed‑form formulas, or a fixed‑step RK4 integrator with fixed parameters. There is no randomness. The "measurement noise" ideas use a fixed seeded table.
- **It mirrors an exam question.** The default parameters are that question's numbers, and an "Exam mode" overlay draws the answer options (arrows A–H, graphs A–H, numbers) on top of the simulation. The student then *sees* which option is right.

Shared building blocks that most ideas reuse:

- a play/pause/scrub time bar;
- vector overlays ($\vec v$, $\vec a$, forces) with an option to show their components;
- linked live graphs (x–t, v–t, a–t, energy bars) with a cursor synced to the animation;
- an "options compass" (8 arrows A–H, used in many DTU questions);
- a "link to solver" button that sends the current parameters to the matching `@solver`.

The tables mark question ids where the **bank currently has no solver**. Those are the biggest wins, because a simulation is often the natural way to answer a *graph* or *direction* question.

### 1. 1‑D kinematics

| # | Simulation | What the student does or sees | Exam questions it reproduces |
|---|---|---|---|
| K1 | **Motion‑graph lab** | Define a piecewise $a(t)$ or $v(t)$ (or pick a preset such as "wolf", "car braking into a bus" or "two x–t curves"). An animal or car moves along a track. Linked x/v/a/speed graphs show the slope, and the area under v–t is shaded. Markers show "standing still", "not accelerating", "furthest from start" and "turning point". | **2019-05/q1–q4** (wolf, no solver), **2017-05/q1**, **2017-08/q2**, **2020-05/q1**, 2024-05/q3, **2024-05/q4** |
| K2 | **Chase / meet** | Two bodies, each with its own $x_0$, $v_0$, $a$ (and an optional delay). The x–t curves are drawn and their intersections are marked with the meeting time and place. | 2026-06/q2, 2025-06/q4, 2017-08/q1 |
| K3 | **Runway / braking distance** | A body starts from rest under thrust F (or brakes). The bar for $v^2 = 2a\Delta x$ grows, and the run stops at the takeoff speed. A unit converter shows km/h ↔ m/s and tonnes ↔ kg. | V25 q7 (Airbus), 2017-08/q1 |
| K4 | **Vertical throw with and without drag** | Two balls side by side: one in vacuum, one with $F = -kv$ or $-kv^2$. The rise time, the fall time and the "speed = 10 m/s" crossing times are shown, and the comparison $t_{up} < t_{down}$ with drag is highlighted. | 2026-06/q3, **2026-06/q8**, 2024-05/q1 |

### 2. 2‑D kinematics and projectiles

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| P1 | **Projectile sandbox** | Sliders for $v_0$, angle and launch height. The trajectory shows $\vec v$ split into its components, with the apex and the symmetric mirror‑half drawn. The readouts are $t_{top}$, $h$, $R$ and $t_{flight}$. | 2020-05/q10 (tennis), 2017-08/q3 (plane drop) |
| P2 | **"Which throw hits?"** ghost mode | Several candidate throws (one per MC option) are drawn as ghost trajectories at the same time. The one that reaches the target lights up. | **2024-05/q5** |
| P3 | **Archer / horizontal shot** | A horizontal launch from distance L shows the drop h. Toggling "symmetry view" mirrors the path into a full parabola, which is the [PG] trick. The symbolic answer $v_0 = \sqrt{gL^2/2h}$ updates live. | 2026-06/q4 |
| P4 | **River crossing** | Drag the boat heading. The boat velocity plus the current, the resulting ground track, and the crossing time against the drift are shown. | 2025-06/q5 |
| P5 | **Δv / average‑acceleration visualiser** | Place $\vec v_1$ and $\vec v_2$ (or pick two points on an orbit). The tool draws $\vec v_2 + (-\vec v_1)$ and snaps the result to the 8‑arrow options compass. | V25 q3, **2020-05/q2** (Moon) |
| P6 | **Diving bird** | A bird flies level, dives and levels out. Its y(t), $v_y(t)$ and $a_y(t)$ are drawn live next to the 8 candidate graphs. | **2025-06/q6** |

### 3. Circular motion

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| C1 | **Car on a circular road** | Throttle/brake slider sets $a_t$. The tool shows $\vec a_c$ (inward), $\vec a_t$ (along or against $\vec v$) and the total $\vec a$, with the options compass overlaid. | **2026-06/q5** |
| C2 | **Centrifuge / rpm converter** | Enter rpm and radius. The rotor spins, and $a_c$ is shown in m/s² and in multiples of g. A solve mode works backwards to R. | 2025-06/q7, 2020-05/q7 |
| C3 | **Vertical circle: rod vs string** | A ball on a rod or a string is kicked from the bottom. Tension is plotted against angle, and the string goes slack when $T = 0$. A "break at θ" option continues the motion as a projectile and reports the maximum height. | 2020-05/q5–q6, 2025-06/q10, 2019-05/q11, 2020-05/q9 |
| C4 | **Coin on a turntable** | Ramp ω up. The tool shows the required $m r\omega^2$ against the available $\mu_s mg$ and marks the moment the coin slips. | 2019-05/q13 |
| C5 | **Conical pendulum / bead in a cone** | Change ω and watch the angle settle. The free‑body diagram shows N or T, mg and the net inward force. | 2017-05/q5, **2017-08/q6** |
| C6 | **Rotating fibre / ring stress** | A spinning ring or fibre shows its tension against ω, compared with the breaking strength. | 2024-05/q14 |

### 4. Forces and Newton's laws

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| F1 | **Free‑body diagram builder** | Scenes: incline, stacked boxes, triangular box, Atwood machine. Click a body to make it "the system", then toggle candidate force arrows (A–H). The tool tells you whether a force is external, an internal N3 pair, or "net force – do not draw". The resulting $\vec a$ is animated. | V25 q6, **2024-05/q7–q10**, **2020-05/q3**, **2017-08/q4** |
| F2 | **Friction regimes** | A push $F(t) = kt$ (or a constant push, or a conveyor‑belt acceleration). Plot $f$ against t: static friction rises with F up to $\mu_s N$, then drops to $\mu_k N$ and the box starts sliding. $a(t)$ and $v(t)$ are shown alongside. | **2026-06/q7**, 2025-06/q9, 2020-05/q13 |
| F3 | **Pulley machines** | An Atwood machine or a block hanging from a table, with optional pulley inertia and an optional "clay hits one side" event. Tension and acceleration are shown live. | 2020-05/q4, 2017-08/q4, 2019-05/q6–q7 |
| F4 | **Two‑string equilibrium** | Drag the attachment points. The tension triangle (head‑to‑tail $T_1 + T_2 + mg = 0$) redraws, and $T_2/T_1$ updates. | 2020-05/q11–q12 |
| F5 | **Pulled train of boxes** | n boxes on a string with friction. Increase n until the string or the static friction gives out. | 2017-05/q4 |
| F6 | **Stacked blocks** | Pull the top or bottom block. The friction between the blocks shows when the stack moves together and when it slips. $a_{cm}$ is shown. | 2025-06/q8 |

### 5. Work, energy and power

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| E1 | **Energy track** | Draw or choose a track with a ramp, loop, spring and friction patches. Live bar chart of K, $U_g$, $U_s$ and $E_{th}$, with $W_{nc} = \Delta E_{mek}$ shown explicitly. Includes a "ski jumper" preset (air‑drag loss, inelastic landing that keeps only $v_x$, friction runout). | 2019‑08 q5 (not in the bank), 2020-05/q5, 2019-05/q10 |
| E2 | **Work from an F(x) graph** | Draw F(x). The shaded signed area gives W, and the matching ΔK is shown. Toggle "constant force at angle θ" to see $Fd\cos\theta$. | 2019-05/q7, 2025-06/q14 |
| E3 | **Conservative vs non‑conservative paths** | Move a box from A to B along 3 paths. With gravity, the work is the same on every path. With friction, it grows with path length. A closed loop gives W = 0 for gravity only. | concept questions, [PG] slides |
| E4 | **Cyclist / car against drag** | $P = Fv$ with $F_{drag} = \tfrac12 c\rho A v^2$. Shows the power against speed and the top speed for a given power, plus the "same distance in 3t" work comparison. | 2026-06/q9, 2025-06/q14 |

### 6. Uncertainty and error propagation

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| U1 | **Precision vs accuracy dartboard** | Three instruments with fixed data series (as in V25 q5). The shots are plotted around the true value, and $\bar x \pm \delta\bar x$ bars are drawn. A z‑score ruler is coloured by the bands (fine / ok / grey / reject). The tool reports "systematic" or "random" for each instrument. | V25 q5, **2025-06/q2** |
| U2 | **Error‑propagation explorer** | Type a formula such as $R = \rho l/A$ or $t(v_0, g)$ and set the relative uncertainties with sliders. A bar chart shows each input's contribution. Toggle independent (quadrature) vs dependent (linear) sums. The result is rounded with the 1–2 significant‑digit convention. | V25 q4, 2024-05/q1–q2 |
| U3 | **Linearisation / regression viewer** | Raw data, then the transformed axes (log–log, $T^2$ against L). The straight line is fitted and the slope uncertainty is shown, so a power law or g can be read off. | 2025-06/q3, 2026-06/q6 |

### 7. Natural scales and dimensional analysis

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| D1 | **Dimension‑matrix explorer** | Pick the variables, e.g. $(m, g, h, k)$ or $(m, v, L, g, F)$. The tool builds the M/L/T exponent matrix, solves for every valid mass, length and time scale (one free exponent, tabulated as in [PG]), and checks MC candidates such as $\sqrt{mL/F}$. | 2024-05/q6, the [PG] example |
| D2 | **Data collapse** | Simulate a fall with linear drag for several masses and heights. Toggle between the raw plot ($t$ against $h$, many curves) and the dimensionless plot ($t/(m/k)$ against $m^2 g/(hk^2)$), where all the curves collapse onto one. | [PG] "faldtid med luftmodstand" |

### 8. Momentum and collisions

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| M1 | **1‑D collision track** | Set the two masses and velocities, and a coefficient‑of‑restitution slider from 0 (perfectly inelastic) to 1 (elastic). Before/after bars show p and K, with a marker for the centre‑of‑mass velocity, which never changes. Symbolic mode uses $m$, $4m$ and $u$ and returns fractions such as 9/25. | 2017-05/q7, 2017-08/q8, 2026-06/q10 |
| M2 | **Explosion / spring release** | Two blocks pushed apart by a compressed spring or a nuclear "split". The released energy is shared in the ratio $K_1/K_2 = m_2/m_1$. | **2017-05/q6**, 2025-06/q11–q12 |
| M3 | **2‑D collision vector board** | Draw the momentum vectors before and after, with the head‑to‑tail sum closing the triangle. Solve for the unknown velocity or recoil direction. | **2024-05/q11**, 2019-05/q14 |
| M4 | **Impulse from F(t)** | Draw the force pulse. The area gives Δp, and the average force gives the contact time. Includes a cannon‑recoil preset and a rocket preset ($a = v_{ex}\dot m/m - g$). | 2019-05/q5, 2019-05/q8 |
| M5 | **Catch then swing** | A child jumps onto a swing (or a bullet hits a block). Momentum is conserved in the impact, then energy carries the swing up to its maximum angle. The kinetic energy lost in the impact is highlighted. | 2019-05/q9, **2017-08/q7** |

### 9. Rotation

| # | Simulation | What the student does or sees | Exam questions |
|---|---|---|---|
| R1 | **Moment‑of‑inertia builder** | Place point masses, rods and discs. A hole is added as negative mass. Drag the axis to see the Steiner term $Md^2$ grow. A "spin‑up race" applies the same torque to two configurations. | 2026-06/q11, 2017-05/q8, the [PG] disc‑with‑hole example |
| R2 | **Rolling race** | A hoop, a disc and a sphere roll down an incline. Shows the K split between translation and rotation, plus the velocity profile of a rolling wheel (contact point at 0, top at $2v_{cm}$). | rolling concept questions |
| R3 | **Slide‑to‑roll transition** | A bowling ball is launched sliding. Friction slows v and spins up ω until $v = \omega R$. Shows the time, the distance and the energy lost. | **2025-06/q13** |
| R4 | **Lever / beam on a support** | A beam on a pivot or triangle with applied forces. Torque arms are drawn, and the support force $N_P \to 0$ shows when tipping starts. α is computed at release, and a falling stick shows α against angle. | 2019‑08 q14–15 (not in the bank), 2017-08/q10, **2017-08/q11**, **2017-05/q12** |
| R5 | **Angular‑momentum coupling** | Drop a disc onto a spinning disc, a ball onto a balanced rod, or a bullet into a cylinder. The L bar stays constant while the K bar drops. Includes an "inverse" mode: given $\omega_2 = \tfrac35\omega_1$, find $I_2$. | 2024‑12 q12 (not in the bank), 2024-05/q13, **2025-06/q15**, 2026-06/q12, 2017-05/q10–q11 |
| R6 | **θ(t) explorer** | Enter $\theta(t)$, for example $at^3 - bt^2$. Plots θ, ω and α. Since $\tau = I\alpha$, the zero‑torque times are marked. Includes a "brake" preset with constant friction torque. | 2020-05/q14, 2019-05/q15 |
| R7 | **Pulley with a hanging mass** | A mass unwinds a heavy pulley. ω is plotted against drop distance, using energy with $I$ included. | **2024-05/q12** |
| R8 | **Right‑hand‑rule 3‑D viewer** | A wheel spins with the ω arrow drawn. Toggle braking or accelerating and the α arrow flips. It is tied to the "bicycle braking" quiz in [PG]. | concept questions |
| R9 | **Flywheel energy density** | Compare $K/m$ for a disc, a ring and a spoked wheel at a given rim speed. | 2026-06/q13 |

### 10. Other app categories (outside the spring notes, but in the bank)

The notes don't cover these categories, but the 10018 exams do. Ideas for completeness:

- **Oscillations:**
  - a mass–spring and physical‑pendulum sandbox that shows x(t), v(t) and the energy exchange;
  - an L/T‑shaped pendulum with its period computed from $I$ and $d$.

  Bank questions: 2019-05/q10, 2017-05/q8–q9.
- **Gravitation:**
  - drop a test mass on an unknown planet and get $g$, then $R$ from $g = GM/R^2$;
  - circular orbits with T against r.

  Bank question: 2017-05/q3.
- **Fluids:**
  - a pipe constriction with continuity and Bernoulli pressure bars;
  - a draining or filling barrel converging to its equilibrium level.

  Bank questions: 2019-05/q12, 2017-08/q5.
- **Thermodynamics:** a pV / TV / TS cycle drawer. Click the states, choose a process type for each leg (isobaric, isochoric, isothermal, adiabatic, linear), and the tool shades $W = \oint p\,dV$, shows the sign of Q for each leg and $\Delta S$, and draws the same cycle in all three diagrams. This also answers the "order of processes" and "which legs add heat" questions.

  Bank questions: **2017-05/q14–q15**, **2017-08/q12, q14**, **2019-05/q16**, **2020-05/q15**, and the process_chain questions.

### Suggested build order

The order is by exam questions unlocked divided by effort:

1. **Shared engine:** time bar, vector overlay, options compass, linked graphs.
2. **K1 motion‑graph lab.** It unlocks 6+ unsolved graph questions.
3. **F1 free‑body diagram builder.** It unlocks 7+ unsolved force‑diagram questions.
4. **C1 + P5.** Acceleration direction with the compass.
5. **M1 collision track + R5 angular‑momentum coupling.** These share the before/after bar UI.
6. **U1 + U2.** Uncertainty questions appear on every 10060 exam.
7. **E1 energy track, R3 slide‑to‑roll, R4 lever,** and so on.

**Bank gaps found while reading [PG]:** V25 (winter 2025), 2024‑12 and 2019‑08 are cited as examples but are not in `data/exams`. If their PDFs can be obtained, they are candidates for the `ingest-exam` workflow.
