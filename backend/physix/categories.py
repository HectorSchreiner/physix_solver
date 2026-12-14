"""Exam topic categories shown on the home page."""

CATEGORIES = [
    {"id": "kinematics", "title": "Kinematics", "courses": ["10018", "10060"],
     "summary": "Motion with constant acceleration, free fall, projectiles, graphs of x, v, a."},
    {"id": "dynamics", "title": "Newton's laws & friction", "courses": ["10018", "10060"],
     "summary": "Free-body diagrams, inclines, stacked and connected blocks, static vs. kinetic friction."},
    {"id": "circular", "title": "Circular motion", "courses": ["10018", "10060"],
     "summary": "Centripetal acceleration, conical pendulum, vertical circles, rotating strings and stress."},
    {"id": "energy", "title": "Work, energy & power", "courses": ["10018", "10060"],
     "summary": "Work–energy theorem, energy conservation, springs, power against drag."},
    {"id": "momentum", "title": "Momentum & collisions", "courses": ["10018", "10060"],
     "summary": "Elastic/inelastic collisions, explosions, impulse, rockets."},
    {"id": "rotation", "title": "Rotation & rigid bodies", "courses": ["10018", "10060"],
     "summary": "Moment of inertia, torque, angular momentum, rolling, flywheels."},
    {"id": "oscillations", "title": "Oscillations", "courses": ["10018", "10060"],
     "summary": "Simple and physical pendulums, mass–spring systems, SHM."},
    {"id": "gravitation", "title": "Gravitation", "courses": ["10018"],
     "summary": "Newton's law of gravitation, surface gravity, circular orbits."},
    {"id": "fluids", "title": "Fluids", "courses": ["10018"],
     "summary": "Continuity, Bernoulli, Torricelli, hydrostatics and buoyancy."},
    {"id": "data", "title": "Data analysis & uncertainty", "courses": ["10060"],
     "summary": "Regression (linear, power law, linearized), error propagation, dimensional analysis."},
    {"id": "thermo", "title": "Thermodynamics", "courses": ["10018"],
     "summary": "Ideal-gas processes and cycles, heat engines, entropy, heat conduction."},
]

BY_ID = {c["id"]: c for c in CATEGORIES}
