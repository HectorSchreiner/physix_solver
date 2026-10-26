"""Formula sheet used by the equation solver and the theory pages.

Each formula is a SymPy-parsable equation string. Symbols use plain ASCII
names; ``g``, ``G``, ``R`` etc. are filled from :data:`units.CONSTANTS`
unless the user marks them as unknown or gives another value.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass


@dataclass
class Formula:
    id: str
    category: str
    name: str
    equation: str
    latex: str
    symbols: dict[str, str]  # symbol -> description (with SI unit)


F = Formula
FORMULAS: list[Formula] = [
    # --- kinematics ---------------------------------------------------------
    F("suvat_x", "kinematics", "Position, constant acceleration", "x = x0 + v0*t + a*t^2/2",
      r"x = x_0 + v_0 t + \tfrac12 a t^2", {"x": "position [m]", "x0": "initial position [m]", "v0": "initial velocity [m/s]", "a": "acceleration [m/s²]", "t": "time [s]"}),
    F("suvat_v", "kinematics", "Velocity, constant acceleration", "v = v0 + a*t",
      r"v = v_0 + a t", {"v": "velocity [m/s]", "v0": "initial velocity [m/s]", "a": "acceleration [m/s²]", "t": "time [s]"}),
    F("suvat_v2", "kinematics", "Timeless equation", "v^2 = v0^2 + 2*a*(x - x0)",
      r"v^2 = v_0^2 + 2a(x-x_0)", {"v": "velocity [m/s]", "v0": "initial velocity [m/s]", "a": "acceleration [m/s²]", "x": "position [m]", "x0": "initial position [m]"}),
    F("suvat_avg", "kinematics", "Average velocity, constant acceleration", "x - x0 = (v0 + v)*t/2",
      r"x - x_0 = \tfrac12 (v_0+v)t", {"x": "position [m]", "x0": "initial position [m]", "v0": "initial velocity [m/s]", "v": "final velocity [m/s]", "t": "time [s]"}),
    F("proj_x", "kinematics", "Projectile, horizontal", "x = v0*cos(theta)*t",
      r"x = v_0\cos\theta\, t", {"x": "horizontal distance [m]", "v0": "launch speed [m/s]", "theta": "launch angle [rad]", "t": "time [s]"}),
    F("proj_y", "kinematics", "Projectile, vertical", "y = y0 + v0*sin(theta)*t - g*t^2/2",
      r"y = y_0 + v_0\sin\theta\, t - \tfrac12 g t^2", {"y": "height [m]", "y0": "initial height [m]", "v0": "launch speed [m/s]", "theta": "launch angle [rad]", "t": "time [s]", "g": "gravity [m/s²]"}),
    # --- dynamics -----------------------------------------------------------
    F("newton2", "dynamics", "Newton's 2nd law", "F = m*a", r"\sum F = m a", {"F": "net force [N]", "m": "mass [kg]", "a": "acceleration [m/s²]"}),
    F("weight", "dynamics", "Weight", "W = m*g", r"W = m g", {"W": "weight [N]", "m": "mass [kg]", "g": "gravity [m/s²]"}),
    F("friction_k", "dynamics", "Kinetic friction", "f = mu_k*N", r"f_k = \mu_k N", {"f": "friction [N]", "mu_k": "kinetic coefficient", "N": "normal force [N]"}),
    F("friction_s", "dynamics", "Max static friction", "f = mu_s*N", r"f_s \le \mu_s N", {"f": "max static friction [N]", "mu_s": "static coefficient", "N": "normal force [N]"}),
    F("incline_a", "dynamics", "Sliding down incline with friction", "a = g*(sin(theta) - mu_k*cos(theta))",
      r"a = g(\sin\theta - \mu_k\cos\theta)", {"a": "acceleration down slope [m/s²]", "theta": "angle [rad]", "mu_k": "kinetic coefficient", "g": "gravity [m/s²]"}),
    F("hooke", "dynamics", "Hooke's law", "F = k*x", r"F = -k x", {"F": "spring force [N]", "k": "spring constant [N/m]", "x": "extension [m]"}),
    F("stress", "dynamics", "Stress", "sigma = F/A", r"\sigma = F/A", {"sigma": "stress [Pa]", "F": "force [N]", "A": "area [m²]"}),
    # --- circular -----------------------------------------------------------
    F("centripetal", "circular", "Centripetal acceleration", "a_c = v^2/r", r"a_c = \frac{v^2}{r} = \omega^2 r", {"a_c": "centripetal acceleration [m/s²]", "v": "speed [m/s]", "r": "radius [m]"}),
    F("centripetal_w", "circular", "Centripetal acceleration (ω)", "a_c = omega^2*r", r"a_c = \omega^2 r", {"a_c": "centripetal acceleration [m/s²]", "omega": "angular speed [rad/s]", "r": "radius [m]"}),
    F("v_omega", "circular", "Speed and angular speed", "v = omega*r", r"v = \omega r", {"v": "speed [m/s]", "omega": "angular speed [rad/s]", "r": "radius [m]"}),
    F("period", "circular", "Period", "T = 2*pi*r/v", r"T = \frac{2\pi r}{v} = \frac{2\pi}{\omega}", {"T": "period [s]", "r": "radius [m]", "v": "speed [m/s]"}),
    # --- energy -------------------------------------------------------------
    F("ke", "energy", "Kinetic energy", "K = m*v^2/2", r"K = \tfrac12 m v^2", {"K": "kinetic energy [J]", "m": "mass [kg]", "v": "speed [m/s]"}),
    F("pe_grav", "energy", "Gravitational potential energy", "U = m*g*h", r"U = m g h", {"U": "potential energy [J]", "m": "mass [kg]", "g": "gravity [m/s²]", "h": "height [m]"}),
    F("pe_spring", "energy", "Spring potential energy", "U = k*x^2/2", r"U = \tfrac12 k x^2", {"U": "potential energy [J]", "k": "spring constant [N/m]", "x": "extension [m]"}),
    F("energy_cons", "energy", "Energy conservation (fall/climb)", "v1^2/2 + g*h1 = v2^2/2 + g*h2",
      r"\tfrac12 v_1^2 + g h_1 = \tfrac12 v_2^2 + g h_2", {"v1": "speed 1 [m/s]", "h1": "height 1 [m]", "v2": "speed 2 [m/s]", "h2": "height 2 [m]", "g": "gravity [m/s²]"}),
    F("work", "energy", "Work by constant force", "W = F*d*cos(phi)", r"W = F d\cos\varphi", {"W": "work [J]", "F": "force [N]", "d": "displacement [m]", "phi": "angle [rad]"}),
    F("power", "energy", "Power", "P = F*v", r"P = F v", {"P": "power [W]", "F": "force [N]", "v": "speed [m/s]"}),
    F("drag", "energy", "Quadratic air drag", "F = k*v^2", r"F = \tfrac12 C\rho A v^2 = k v^2", {"F": "drag force [N]", "k": "½CρA [kg/m]", "v": "speed [m/s]"}),
    # --- momentum -----------------------------------------------------------
    F("momentum", "momentum", "Momentum", "p = m*v", r"p = m v", {"p": "momentum [kg m/s]", "m": "mass [kg]", "v": "velocity [m/s]"}),
    F("p_cons", "momentum", "Momentum conservation (1D, 2 bodies)", "m1*v1 + m2*v2 = m1*u1 + m2*u2",
      r"m_1 v_1 + m_2 v_2 = m_1 u_1 + m_2 u_2", {"m1": "mass 1 [kg]", "m2": "mass 2 [kg]", "v1": "v1 before [m/s]", "v2": "v2 before [m/s]", "u1": "v1 after [m/s]", "u2": "v2 after [m/s]"}),
    F("impulse", "momentum", "Impulse", "J = F*t", r"J = F\Delta t = \Delta p", {"J": "impulse [N s]", "F": "average force [N]", "t": "duration [s]"}),
    F("rocket_thrust", "momentum", "Rocket acceleration", "a = u*mdot/m - g", r"a = \frac{u\,\dot m}{m} - g", {"a": "acceleration [m/s²]", "u": "exhaust speed [m/s]", "mdot": "burn rate [kg/s]", "m": "current mass [kg]", "g": "gravity [m/s²]"}),
    F("p_ke", "momentum", "Kinetic energy from momentum", "K = p^2/(2*m)", r"K = \frac{p^2}{2m}", {"K": "kinetic energy [J]", "p": "momentum [kg m/s]", "m": "mass [kg]"}),
    # --- rotation -----------------------------------------------------------
    F("torque", "rotation", "Newton's 2nd law, rotation", "tau = I*alpha", r"\tau = I\alpha", {"tau": "torque [N m]", "I": "moment of inertia [kg m²]", "alpha": "angular acceleration [rad/s²]"}),
    F("ang_mom", "rotation", "Angular momentum", "L_ang = I*omega", r"L = I\omega", {"L_ang": "angular momentum [kg m²/s]", "I": "moment of inertia [kg m²]", "omega": "angular speed [rad/s]"}),
    F("rot_ke", "rotation", "Rotational kinetic energy", "K = I*omega^2/2", r"K = \tfrac12 I\omega^2", {"K": "kinetic energy [J]", "I": "moment of inertia [kg m²]", "omega": "angular speed [rad/s]"}),
    F("parallel_axis", "rotation", "Parallel-axis theorem", "I = I_cm + m*d^2", r"I = I_{cm} + m d^2", {"I": "moment about axis [kg m²]", "I_cm": "moment about CM [kg m²]", "m": "mass [kg]", "d": "axis distance [m]"}),
    F("omega_t", "rotation", "Angular velocity, const α", "omega = omega0 + alpha*t", r"\omega = \omega_0 + \alpha t", {"omega": "angular speed [rad/s]", "omega0": "initial angular speed [rad/s]", "alpha": "angular acceleration [rad/s²]", "t": "time [s]"}),
    F("rolling", "rotation", "Rolling without slipping down incline", "a = g*sin(theta)/(1 + c)", r"a = \frac{g\sin\theta}{1+c},\; I = c\,mR^2", {"a": "acceleration [m/s²]", "theta": "angle [rad]", "c": "I/(mR²)", "g": "gravity [m/s²]"}),
    # --- oscillations -------------------------------------------------------
    F("spring_period", "oscillations", "Mass-spring period", "T = 2*pi*sqrt(m/k)", r"T = 2\pi\sqrt{m/k}", {"T": "period [s]", "m": "mass [kg]", "k": "spring constant [N/m]"}),
    F("pendulum_period", "oscillations", "Simple pendulum period", "T = 2*pi*sqrt(l/g)", r"T = 2\pi\sqrt{l/g}", {"T": "period [s]", "l": "length [m]", "g": "gravity [m/s²]"}),
    F("phys_pendulum", "oscillations", "Physical pendulum period", "T = 2*pi*sqrt(I/(m*g*d))", r"T = 2\pi\sqrt{\frac{I}{m g d}}", {"T": "period [s]", "I": "moment about pivot [kg m²]", "m": "mass [kg]", "d": "pivot–CM distance [m]", "g": "gravity [m/s²]"}),
    F("shm_v", "oscillations", "SHM speed at displacement", "v = omega*sqrt(A^2 - x^2)", r"v = \omega\sqrt{A^2-x^2}", {"v": "speed [m/s]", "omega": "angular frequency [rad/s]", "A": "amplitude [m]", "x": "displacement [m]"}),
    # --- gravitation --------------------------------------------------------
    F("newton_grav", "gravitation", "Newton's law of gravitation", "F = G*M*m/r^2", r"F = \frac{GMm}{r^2}", {"F": "force [N]", "M": "mass 1 [kg]", "m": "mass 2 [kg]", "r": "distance [m]", "G": "gravitational constant"}),
    F("surface_g", "gravitation", "Surface gravity", "g_p = G*M/R_p^2", r"g = \frac{GM}{R^2}", {"g_p": "surface gravity [m/s²]", "M": "planet mass [kg]", "R_p": "planet radius [m]", "G": "gravitational constant"}),
    F("orbit_v", "gravitation", "Circular orbit speed", "v = sqrt(G*M/r)", r"v = \sqrt{GM/r}", {"v": "orbital speed [m/s]", "M": "central mass [kg]", "r": "orbit radius [m]", "G": "gravitational constant"}),
    F("kepler3", "gravitation", "Kepler's 3rd law", "T^2 = 4*pi^2*r^3/(G*M)", r"T^2 = \frac{4\pi^2 r^3}{GM}", {"T": "period [s]", "r": "orbit radius [m]", "M": "central mass [kg]", "G": "gravitational constant"}),
    # --- fluids -------------------------------------------------------------
    F("continuity", "fluids", "Continuity", "A1*v1 = A2*v2", r"A_1 v_1 = A_2 v_2", {"A1": "area 1 [m²]", "v1": "speed 1 [m/s]", "A2": "area 2 [m²]", "v2": "speed 2 [m/s]"}),
    F("bernoulli", "fluids", "Bernoulli", "p1 + rho*v1^2/2 + rho*g*h1 = p2 + rho*v2^2/2 + rho*g*h2",
      r"p_1 + \tfrac12\rho v_1^2 + \rho g h_1 = p_2 + \tfrac12\rho v_2^2 + \rho g h_2", {"p1": "pressure 1 [Pa]", "p2": "pressure 2 [Pa]", "rho": "density [kg/m³]", "v1": "speed 1 [m/s]", "v2": "speed 2 [m/s]", "h1": "height 1 [m]", "h2": "height 2 [m]", "g": "gravity"}),
    F("torricelli", "fluids", "Torricelli", "v = sqrt(2*g*h)", r"v = \sqrt{2gh}", {"v": "outflow speed [m/s]", "h": "depth [m]", "g": "gravity"}),
    F("hydrostatic", "fluids", "Hydrostatic pressure", "p = p0 + rho*g*h", r"p = p_0 + \rho g h", {"p": "pressure [Pa]", "p0": "surface pressure [Pa]", "rho": "density [kg/m³]", "h": "depth [m]", "g": "gravity"}),
    F("buoyancy", "fluids", "Buoyancy (Archimedes)", "F_b = rho*V*g", r"F_b = \rho_{fl} V g", {"F_b": "buoyant force [N]", "rho": "fluid density [kg/m³]", "V": "submerged volume [m³]", "g": "gravity"}),
    # --- data analysis ------------------------------------------------------
    F("pendulum_g", "data", "g from pendulum slope (T² vs l)", "g = 4*pi^2/a", r"T^2 = \frac{4\pi^2}{g}\,l \Rightarrow g = \frac{4\pi^2}{a}", {"g": "gravity [m/s²]", "a": "slope of T² vs l [s²/m]"}),
    F("rel_unc_power", "data", "Relative uncertainty of a power", "df/f = abs(n)*dx/x", r"f = x^n:\; \frac{\delta f}{f} = |n|\frac{\delta x}{x}", {"df": "uncertainty of f", "f": "value of f", "n": "exponent", "dx": "uncertainty of x", "x": "value of x"}),
    F("std_error", "data", "Standard error of the mean", "se = s/sqrt(n)", r"\sigma_{\bar x} = \frac{s}{\sqrt n}", {"se": "standard error", "s": "sample std. deviation", "n": "number of measurements"}),
    F("z_score", "data", "Deviation in standard deviations", "z = abs(x - xbar)/s", r"z = \frac{|x - \bar x|}{s}", {"z": "z-score", "x": "measurement", "xbar": "mean", "s": "standard deviation"}),
    # --- thermodynamics -----------------------------------------------------
    F("ideal_gas", "thermo", "Ideal gas law", "p*V = n*R*T", r"pV = nRT", {"p": "pressure [Pa]", "V": "volume [m³]", "n": "amount [mol]", "T": "temperature [K]", "R": "gas constant"}),
    F("first_law", "thermo", "First law", "dU = Q - W", r"\Delta U = Q - W", {"dU": "change in internal energy [J]", "Q": "heat added [J]", "W": "work by gas [J]"}),
    F("du", "thermo", "Internal energy change", "dU = n*Cv*dT", r"\Delta U = n C_V \Delta T", {"dU": "ΔU [J]", "n": "amount [mol]", "Cv": "molar heat capacity [J/(mol K)]", "dT": "ΔT [K]"}),
    F("w_iso", "thermo", "Isothermal work", "W = n*R*T*log(V2/V1)", r"W = nRT\ln\frac{V_2}{V_1}", {"W": "work by gas [J]", "n": "amount [mol]", "T": "temperature [K]", "V1": "V1 [m³]", "V2": "V2 [m³]", "R": "gas constant"}),
    F("adiabatic", "thermo", "Adiabatic TV relation", "T1*V1^(gamma-1) = T2*V2^(gamma-1)", r"T_1V_1^{\gamma-1} = T_2V_2^{\gamma-1}", {"T1": "T1 [K]", "V1": "V1 [m³]", "T2": "T2 [K]", "V2": "V2 [m³]", "gamma": "Cp/Cv"}),
    F("carnot", "thermo", "Carnot efficiency", "eta = 1 - T_c/T_h", r"\eta = 1 - \frac{T_C}{T_H}", {"eta": "efficiency", "T_c": "cold reservoir [K]", "T_h": "hot reservoir [K]"}),
    F("conduction", "thermo", "Heat conduction", "H = k*A*(T_h - T_c)/Lx", r"H = kA\frac{T_H - T_C}{L}", {"H": "heat current [W]", "k": "conductivity [W/(m K)]", "A": "area [m²]", "T_h": "hot temp [K]", "T_c": "cold temp [K]", "Lx": "length [m]"}),
    F("heat_cap", "thermo", "Heating", "Q = m*c*dT", r"Q = m c\Delta T", {"Q": "heat [J]", "m": "mass [kg]", "c": "specific heat [J/(kg K)]", "dT": "ΔT [K]"}),
    F("latent", "thermo", "Phase change", "Q = m*L_f", r"Q = m L", {"Q": "heat [J]", "m": "mass [kg]", "L_f": "latent heat [J/kg]"}),
    F("radiation", "thermo", "Stefan–Boltzmann", "H = e*sigma_sb*A*T^4", r"H = e\sigma A T^4", {"H": "radiated power [W]", "e": "emissivity", "sigma_sb": "5.67e-8 W/(m² K⁴)", "A": "area [m²]", "T": "temperature [K]"}),
]

BY_ID = {f.id: f for f in FORMULAS}


def formulas_for(category: str | None = None) -> list[dict]:
    return [asdict(f) for f in FORMULAS if category is None or f.category == category]
