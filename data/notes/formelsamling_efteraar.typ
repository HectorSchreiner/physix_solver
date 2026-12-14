// Formelsamling – 10060 Fysik (PG), efterårspensum
// Samme opsætning som "Fysik (PG) formelsamling til forårspensum".
// Byg: typst compile data/notes/formelsamling_efteraar.typ

#let rod = rgb("#990000")
#let graa = luma(110)

#set document(title: "Formelsamling – 10060 Fysik, efterårspensum")
#set text(lang: "da", font: "Open Sans", size: 10pt)
#show math.equation: set text(font: "New Computer Modern Math", size: 11pt)
#set par(leading: 0.62em, spacing: 0.9em)
#set page(paper: "a4", margin: (x: 2.1cm, top: 2.2cm, bottom: 2.2cm))

// Overskrifter som i forårsudgaven: H1 stor sort, H2 mellem, H3 lille fed
#show heading.where(level: 1): it => {
  pagebreak(weak: true)
  set text(17pt, weight: "semibold")
  block(above: 0em, below: 0.6em, it.body)
}
#show heading.where(level: 2): it => {
  set text(13pt, weight: "semibold")
  block(above: 1.6em, below: 0.7em, it.body)
}
#show heading.where(level: 3): it => {
  set text(10.5pt, weight: "bold")
  block(above: 1.4em, below: 0.55em, it.body)
}

// Gul markering til tips og forudsætninger
#let gul(body) = highlight(fill: rgb("#ffff00"), extent: 1pt)[#body]
#let tip(body) = par({
  show math.equation: it => box(fill: rgb("#ffff00"), outset: (y: 1pt), it)
  gul(emph(body))
})

// En formel: underoverskrift, forklaring, centreret ligning, evt. tip
#let formel(titel, tekst: none, eq, efter: none, note: none) = {
  heading(level: 3, titel)
  if tekst != none { par(tekst) }
  align(center, block(above: 0.7em, below: 0.7em, eq))
  if efter != none { par(efter) }
  if note != none { tip(note) }
}

// Notationstabel: (parameter, notation, enhed) i to kolonnepar
#let notation(..rows) = {
  let r = rows.pos()
  let n = calc.ceil(r.len() / 2)
  let lft = r.slice(0, n)
  let rgt = r.slice(n)
  let cells = ()
  for i in range(n) {
    cells += lft.at(i)
    cells += if i < rgt.len() { rgt.at(i) } else { ([], [], []) }
  }
  set text(9pt)
  table(
    columns: (1.5fr, auto, auto, 1.5fr, auto, auto),
    stroke: 0.5pt + luma(200),
    inset: (x: 4pt, y: 5pt),
    fill: (x, y) => if y == 0 { luma(245) } else { none },
    align: (x, y) => if calc.rem(x, 3) == 1 { center + horizon } else { left + horizon },
    [Parameter], [Notation], [SI-enhed], [Parameter], [Notation], [SI-enhed],
    ..cells,
  )
}

// ======================================================================= FORSIDE
#page(margin: (x: 2.4cm, top: 2.4cm, bottom: 2.4cm), numbering: none)[
  #rect(width: 100%, height: 9pt, fill: rod)
  #v(0.3cm)
  #text(8pt, tracking: 1.5pt, fill: graa)[DANMARKS TEKNISKE UNIVERSITET]
  #v(1.6cm)
  #text(46pt, weight: "bold", fill: luma(30))[Formel-]
  #v(-1.35cm)
  #text(46pt, weight: "bold", fill: luma(30))[samling]
  #v(0.5cm)
  #rect(width: 30%, height: 4pt, fill: rod)
  #v(0.4cm)
  #text(22pt, weight: "bold", fill: rod)[10060 Fysik]
  #v(-0.25cm)
  #text(13pt, fill: graa)[(Polyteknisk grundlag)]
  #v(0.15cm)
  #text(13pt, weight: "semibold")[Efterårspensum]
  #v(1.4cm)
  #grid(columns: (1fr, 1fr), gutter: 1cm,
    [
      #text(8pt, tracking: 1.5pt, fill: graa)[INDHOLD] \
      #v(0.1cm)
      #text(11pt, weight: "bold")[Termodynamik, gravitation og elektromagnetisme] \
      #text(8.5pt, fill: graa)[University Physics Vol. 2, kap. 1–5, 7, 9–13 + Vol. 1 kap. 13]
    ],
    align(center + horizon)[
      // lille figur: idealgas i pV-diagram (isotermer)
      #box(width: 5cm, height: 3.4cm)[
        #place(line(start: (0.3cm, 3.1cm), end: (4.8cm, 3.1cm), stroke: 0.8pt))
        #place(line(start: (0.3cm, 3.1cm), end: (0.3cm, 0.1cm), stroke: 0.8pt))
        #place(dx: 0.0cm, dy: -0.05cm, text(9pt, style: "italic")[p])
        #place(dx: 4.85cm, dy: 2.9cm, text(9pt, style: "italic")[V])
        #for (k, c) in ((0.55, luma(150)), (0.95, rod), (1.45, luma(150))) {
          let pts = range(0, 31).map(i => {
            let x = 0.65 + i * 0.13
            (x * 1cm, (3.1 - k * 1.25 / x * 1.6) * 1cm)
          }).filter(p => p.at(1) > 0.1cm)
          place(curve(stroke: 1pt + c, curve.move(pts.first()), ..pts.slice(1).map(q => curve.line(q))))
        }
        #place(dx: 3.6cm, dy: 1.75cm, text(8pt, fill: rod, style: "italic")[T = konst.])
      ]
    ],
  )
  #v(1fr)
  #line(length: 100%, stroke: 0.5pt + luma(190))
  #v(0.3cm)
  #grid(columns: (1fr, 1fr), gutter: 1cm,
    [
      #text(8pt, tracking: 1.5pt, fill: graa)[KILDER] \
      #v(0.05cm)
      #text(9pt)[Forelæsningsslides efterår 2026 (fire parallelle forelæsningsspor), DTU Learn.]
    ],
    [
      #text(8pt, tracking: 1.5pt, fill: graa)[KONVENTION] \
      #v(0.05cm)
      #text(9pt)[$g = 9.82 "m/s"^2$. Temperaturer i kelvin i alle gas-, maskine- og entropiformler.]
    ],
  )
]

// ======================================================================= INDHOLD
#set page(numbering: "1", number-align: right)
#counter(page).update(1)

#show outline.entry.where(level: 1): it => {
  set text(12.5pt, weight: "semibold")
  block(above: 1.1em, it)
}
#show outline.entry.where(level: 2): it => {
  set text(10pt, weight: "bold")
  block(above: 0.75em, it)
}
#show outline.entry.where(level: 3): it => {
  set text(8.8pt)
  it
}
#outline(title: none, depth: 3, indent: 1.1em)

// ======================================================================= 1
= Temperatur og varme

#tip[I dette afsnit regnes temperaturer i kelvin, med mindre andet er angivet. En temperaturforskel $Delta T$ er den samme i °C og K.]

== Oversigt over notation og enheder
#notation(
  ([Temperatur], [$T$], [K]),
  ([Varme], [$Q$], [J]),
  ([Masse], [$m$], [kg]),
  ([Specifik varmekapacitet], [$c$], [J/(kg K)]),
  ([Stofmængde], [$n$], [mol]),
  ([Molær varmekapacitet], [$C$], [J/(mol K)]),
  ([Længde / areal / volumen], [$L, A, V$], [m, m², m³]),
  ([Længdeudvidelseskoefficient], [$alpha$], [K⁻¹]),
  ([Volumenudvidelseskoefficient], [$beta$], [K⁻¹]),
  ([Specifik smelte-/fordampningsvarme], [$L_f, L_v$], [J/kg]),
  ([Varmestrøm (effekt)], [$P$], [W]),
  ([Varmeledningsevne], [$k$], [W/(m K)]),
  ([Emissivitet], [$e$], [–]),
  ([Stefan–Boltzmanns konstant], [$sigma$], [W/(m² K⁴)]),
)

== Temperatur og termisk ligevægt

#formel("Kelvin og celsius",
  tekst: [På den absolutte temperaturskala måles temperaturen $T_K$ i kelvin og relateres til temperaturen $T_C$ i grader celsius ved],
  $ T_K = T_C + 273.15 $,
  efter: [Det absolutte nulpunkt er $T = 0 "K"$.])

#formel("Termodynamikkens 0. lov",
  tekst: [Hvis to systemer A og B hver er i termisk ligevægt med et tredje system C, så er A og B også i termisk ligevægt med hinanden:],
  $ A tilde C quad "og" quad B tilde C quad => quad A tilde B $)

== Termisk udvidelse

#formel("Længdeudvidelse",
  tekst: [Ændres temperaturen af et materiale, udvider det sig eller trækker sig sammen. I én dimension gælder:],
  $ Delta L = alpha L Delta T $)

#formel("Arealudvidelse",
  $ Delta A = 2 alpha A Delta T $,
  efter: [Et hul i en plade udvider sig, som om det var lavet af materialet.])

#formel("Volumenudvidelse",
  $ Delta V = beta V Delta T, quad quad beta approx 3 alpha $)

== Varme

#formel("Varme uden faseovergang",
  tekst: [Varme er energi, der udveksles mellem to systemer i termisk kontakt pga. deres temperaturforskel. Så længe systemet ikke undergår en faseovergang, gælder],
  $ Q = m c Delta T = n C Delta T $)

#formel("Varme ved faseovergang",
  tekst: [Ved en faseovergang går al tilført varme til at ændre tilstandsform, og temperaturen står stille:],
  $ Q = plus.minus m L $,
  efter: [hvor $L_f$ er smeltevarmen og $L_v$ fordampningsvarmen. For vand er $L_f = 334 "kJ/kg"$ og $L_v = 2260 "kJ/kg"$.])

#formel("Kalorimetri",
  tekst: [I et varmeisoleret system (et kalorimeter) er summen af varmeoverførslerne mellem systemets dele nul:],
  $ Q_"hot" + Q_"cold" = 0 $,
  note: [Husk at tjekke, om fx is når at smelte helt, før du regner sluttemperaturen ud.])

== Varmeoverførsel
Varme kan overføres på tre måder: varmeledning (konduktion), varmekonvektion og varmestråling (radiation). Konvektion har ingen simpel formel i kurset.

#formel("Varmestrøm",
  $ P = (d Q)/(d t) $)

#formel("Varmeledning",
  tekst: [Gennem et materiale med tykkelse $d$, areal $A$ og varmeledningsevne $k$ mellem temperaturerne $T_h > T_c$:],
  $ P = (k A (T_h - T_c))/d $)

#formel("Varmestråling",
  tekst: [Nettoeffekten udstrålet fra et legeme med temperatur $T_1$ i omgivelser med temperatur $T_2$:],
  $ P_"net" = sigma e A (T_2^4 - T_1^4), quad quad sigma = 5.67 dot 10^(-8) "W m"^(-2) "K"^(-4) $,
  note: [Temperaturerne skal være i kelvin.])

// ======================================================================= 2
= Kinetisk gasteori

#tip[Formlerne i dette afsnit gælder for en idealgas. $p$ i Pa, $V$ i m³ og $T$ i K.]

== Oversigt over notation og enheder
#notation(
  ([Tryk], [$p$], [Pa]),
  ([Volumen], [$V$], [m³]),
  ([Antal molekyler], [$N$], [–]),
  ([Stofmængde], [$n$], [mol]),
  ([Molekylemasse], [$m$], [kg]),
  ([Molar masse], [$M$], [kg/mol]),
  ([Boltzmanns konstant], [$k_B$], [J/K]),
  ([Gaskonstanten], [$R$], [J/(mol K)]),
  ([Indre energi], [$E_"int"$], [J]),
  ([Antal frihedsgrader], [$d$], [–]),
  ([Middelvejlængde], [$lambda$], [m]),
  ([Middeltid mellem stød], [$tau$], [s]),
)

== Idealgasligningen

#formel("Idealgasligningen",
  tekst: [Udtrykt ved antal mol hhv. antal molekyler:],
  $ p V = n R T = N k_B T, quad quad R = N_A k_B $)

#formel("Idealgas med konstant stofmængde",
  tekst: [For en lukket gas mellem to tilstande gælder],
  $ (p_1 V_1)/T_1 = (p_2 V_2)/T_2 $)

#formel("Van der Waals-ligningen",
  tekst: [For en reel gas med tiltrækning mellem molekylerne ($a$) og egetvolumen ($b$):],
  $ [p + a (n/V)^2] (V - n b) = n R T $)

== Molekylernes bevægelse

#formel("Tryk og molekylefart",
  $ p V = 1/3 N m overline(v^2) $)

#formel("Gennemsnitlig translatorisk kinetisk energi",
  tekst: [Temperaturen er et mål for molekylernes gennemsnitlige translatoriske energi:],
  $ overline(K) = 1/2 m overline(v^2) = 3/2 k_B T $,
  note: [Den gennemsnitlige kinetiske energi afhænger kun af temperaturen – ikke af gastypen.])

#formel("Indre energi af en enatomig idealgas",
  $ E_"int" = 3/2 N k_B T = 3/2 n R T $,
  efter: [Generelt er $E_"int" = d/2 n R T$.])

#formel("rms-fart",
  $ v_"rms" = sqrt((3 k_B T)/m) = sqrt((3 R T)/M) $,
  note: [Den molare masse $M$ skal være i kg/mol.])

#formel("Middelfart",
  $ overline(v) = sqrt((8 k_B T)/(pi m)) = sqrt((8 R T)/(pi M)) $)

#formel("Mest sandsynlige fart",
  $ v_p = sqrt((2 k_B T)/m) = sqrt((2 R T)/M) $,
  efter: [Der gælder altid $v_p < overline(v) < v_"rms"$.])

#formel("Maxwell–Boltzmann-fordelingen",
  $ f(v) = 4/sqrt(pi) (m/(2 k_B T))^(3/2) v^2 e^(-m v^2 slash 2 k_B T) $,
  efter: [Ved højere temperatur bliver fordelingen fladere og forskydes mod højere fart.])

#formel("Middelvejlængde",
  tekst: [Den gennemsnitlige strækning et molekyle med radius $r$ bevæger sig mellem to stød:],
  $ lambda = V/(4 sqrt(2) pi r^2 N) = (k_B T)/(4 sqrt(2) pi r^2 p) $)

#formel("Middeltid mellem stød",
  $ tau = (k_B T)/(4 sqrt(2) pi r^2 p v_"rms") $)

== Varmekapacitet og frihedsgrader

#formel("Varme ved konstant volumen",
  $ Q = n C_V Delta T $)

#formel("Molær varmekapacitet ved konstant volumen",
  tekst: [Bestemt af antallet af frihedsgrader $d$ (ækvipartitionsprincippet):],
  $ C_V = d/2 R $,
  efter: [Enatomig gas: $d = 3$. Toatomig gas (stuetemperatur): $d = 5$.])

// ======================================================================= 3
= Termodynamikkens første hovedsætning

#tip[$W$ er arbejdet udført _af_ systemet på omgivelserne, og $Q > 0$ når varme tilføres systemet.]

== Oversigt over notation og enheder
#notation(
  ([Indre energi], [$E_"int"$], [J]),
  ([Varme tilført systemet], [$Q$], [J]),
  ([Arbejde udført af systemet], [$W$], [J]),
  ([Molær varmekapacitet, konstant volumen], [$C_V$], [J/(mol K)]),
  ([Molær varmekapacitet, konstant tryk], [$C_p$], [J/(mol K)]),
  ([Varmekapacitetsforholdet], [$gamma$], [–]),
)

== Første hovedsætning

#formel("Termodynamikkens første hovedsætning",
  tekst: [Ændringen i et systems indre energi er den tilførte varme minus det udførte arbejde:],
  $ Delta E_"int" = Q - W $,
  efter: [I nogle fremstillinger defineres $W$ som arbejde udført _på_ systemet; så skrives $Delta U = Q + W$.])

#formel("Arbejde ved volumenændring",
  tekst: [Arbejdet er arealet under kurven i et pV-diagram:],
  $ W = integral_(V_1)^(V_2) p thin d V $,
  efter: [Ved ekspansion er $W > 0$.])

#formel("Indre energi af en idealgas",
  $ Delta E_"int" = n C_V Delta T $,
  note: [Gælder for alle processer for en idealgas – den indre energi afhænger kun af temperaturen.])

#formel("Sammenhæng mellem isobar og isochor varmekapacitet",
  $ C_p = C_V + R $)

#formel("Varmekapacitetsforholdet",
  $ gamma = C_p / C_V = 1 + 2/d $,
  efter: [Enatomig gas: $gamma = 5 slash 3$. Toatomig gas: $gamma = 7 slash 5 = 1.4$.])

#formel("Kredsproces",
  tekst: [Efter en hel omgang er systemet tilbage i samme tilstand:],
  $ Delta E_"int" = 0 quad => quad Q = W $,
  efter: [Nettoarbejdet er arealet omsluttet af kredsprocessen i pV-diagrammet.])

== De fire vigtige processer

#formel("Isobar proces (konstant tryk)",
  $ W = p (V_2 - V_1) = n R Delta T, quad quad Q = n C_p Delta T, quad quad Delta E_"int" = n C_V Delta T $)

#formel("Isochor proces (konstant volumen)",
  $ W = 0, quad quad Delta E_"int" = Q = n C_V Delta T $)

#formel("Isoterm proces (konstant temperatur)",
  tekst: [For en idealgas er $Delta E_"int" = 0$, så $Q = W$:],
  $ W = n R T ln(V_2/V_1) = n R T ln(p_1/p_2) $)

#formel("Adiabatisk proces (ingen varmeudveksling)",
  tekst: [$Q = 0$, så $Delta E_"int" = -W$. For en idealgas:],
  $ W = n C_V (T_1 - T_2) = 1/(gamma - 1) (p_1 V_1 - p_2 V_2) $)

#formel("Adiabatens ligning",
  $ p V^gamma = "konstant", quad quad T V^(gamma - 1) = "konstant" $,
  efter: [Dvs. $p_2 = p_1 (V_1 slash V_2)^gamma$ og $T_2 = T_1 (V_1 slash V_2)^(gamma - 1)$.])

// ======================================================================= 4
= Termodynamikkens anden hovedsætning

#tip[Forelæsningerne bruger to fortegnskonventioner. Her er $Q_h$, $Q_c$ og $W$ alle positive størrelser, så $W = Q_h - Q_c$. I bogen (og mandagsforelæsningerne) er $Q_c < 0$, og så skrives $W = Q_h + Q_c$.]

== Oversigt over notation og enheder
#notation(
  ([Varme fra varmt reservoir], [$Q_h$], [J]),
  ([Varme til/fra koldt reservoir], [$Q_c$], [J]),
  ([Arbejde pr. omgang], [$W$], [J]),
  ([Reservoirtemperaturer], [$T_h, T_c$], [K]),
  ([Effektivitet], [$e$], [–]),
  ([Ydelsesfaktor (COP)], [$K_R, K_P$], [–]),
  ([Entropi], [$S$], [J/K]),
  ([Entalpi pr. kg], [$h$], [J/kg]),
)

== Varmemaskiner, køleskabe og varmepumper

#formel("Energibalance pr. omgang",
  $ W = Q_h - Q_c $)

#formel("Varmemaskinens effektivitet",
  $ e = W/Q_h = 1 - Q_c/Q_h $)

#formel("Køleskabets ydelsesfaktor",
  $ K_R = Q_c / W $)

#formel("Varmepumpens ydelsesfaktor",
  $ K_P = Q_h / W = K_R + 1 $)

#formel("Termodynamikkens anden hovedsætning",
  tekst: [Varmemaskineversionen: ingen maskine kan omdanne varme fuldstændigt til arbejde. Kølemaskineversionen: varme kan ikke af sig selv overføres fra et koldt til et varmt legeme:],
  $ e < 1, quad quad K < infinity $)

== Carnot-maskinen

#formel("Carnot-cyklussen",
  tekst: [To isotermer (MN ved $T_h$ og OP ved $T_c$) og to adiabater (NO og PM):],
  $ Q_h = n R T_h ln(V_N/V_M), quad quad Q_c = n R T_c ln(V_O/V_P), quad quad T_h V_N^(gamma - 1) = T_c V_O^(gamma - 1) $)

#formel("Carnot-effektivitet",
  tekst: [Den største effektivitet en varmemaskine mellem $T_h$ og $T_c$ kan opnå:],
  $ e_"Carnot" = 1 - T_c / T_h $)

#formel("Carnot-køleskab og -varmepumpe",
  $ K_(R,"Carnot") = T_c / (T_h - T_c), quad quad K_(P,"Carnot") = T_h / (T_h - T_c) $,
  note: [En lille temperaturforskel giver en stor ydelsesfaktor.])

== Entropi

#formel("Entropiændring ved konstant temperatur",
  tekst: [For en reversibel proces ved konstant temperatur:],
  $ Delta S = Q / T $,
  efter: [Ved en faseovergang er $Delta S = m L slash T$.])

#formel("Entropiændring, generel proces",
  $ Delta S = integral_"start"^"slut" 1/T d Q $)

#formel("Entropiændring ved opvarmning",
  $ Delta S = m c ln(T_2 / T_1) $)

#formel("Fri ekspansion af en idealgas",
  tekst: [Processen er irreversibel, men $S$ er en tilstandsvariabel, så den regnes langs en reversibel isoterm:],
  $ Delta S = n R ln(V_b / V_a) > 0 $)

#formel("Termodynamikkens anden hovedsætning (entropi)",
  tekst: [Når der tages højde for alle dele i et system, vil entropien aldrig aftage:],
  $ Delta S_"univers" >= 0 $,
  efter: [Lighedstegnet gælder kun for reversible processer. Et reservoir ved temperatur $T$ der afgiver varmen $Q$ får $Delta S = -Q slash T$.])

== Varmepumper i praksis

#formel("Entalpi",
  $ h = E_"int" + p V $)

#formel("Varmepumpe i et ph-diagram",
  tekst: [Pr. kg kølemiddel: kompression 1→2, kondensation 2→3, ekspansion 3→4, fordampning 4→1:],
  $ Q_c = h_1 - h_4, quad quad W = h_2 - h_1, quad quad Q_h = h_2 - h_3 $)

#formel("COP fra et ph-diagram",
  $ K_P = Q_h / W = (-Delta h_(2 -> 3)) / (Delta h_(1 -> 2)) $)

#formel("Sæson-COP",
  $ "SCOP" = "årets varme" / "årets strøm" $)

#formel("Reel varmepumpe",
  $ K_(P,"reel") < T_h / (T_h - T_c) $,
  efter: [Eksempel fra forelæsningen: en reel varmepumpe har $K_P approx 3.3$–$3.8$, mens Carnot giver $approx 6.8$ fra −10 °C til 35 °C.])

// ======================================================================= 5
= Gravitation

#tip[Afstanden $r$ måles altid fra centrum af det tiltrækkende legeme.]

== Oversigt over notation og enheder
#notation(
  ([Gravitationskonstanten], [$G$], [N m²/kg²]),
  ([Masse af planet / stjerne], [$M$], [kg]),
  ([Afstand fra centrum], [$r$], [m]),
  ([Planetens radius], [$R$], [m]),
  ([Omløbstid], [$T$], [s]),
  ([Halv storakse], [$a$], [m]),
  ([Excentricitet], [$e$], [–]),
)

== Newtons gravitationslov

#formel("Gravitationskraften",
  $ arrow(F)_(12) = G (m_1 m_2)/r^2 hat(r)_(12), quad quad G = 6.674 dot 10^(-11) "N m"^2"/kg"^2 $)

#formel("Tyngdeacceleration",
  $ g = G M / r^2 $,
  efter: [Ved overfladen er $r = R$; i højden $h$ over overfladen er $r = R + h$.])

== Energi

#formel("Gravitationel potentiel energi",
  tekst: [Med nulpunkt uendeligt langt væk:],
  $ U = -(G M m)/r $,
  note: [Brug denne i stedet for $m g h$, når afstandene er store.])

#formel("Bevarelse af energi",
  $ 1/2 m v_1^2 - (G M m)/r_1 = 1/2 m v_2^2 - (G M m)/r_2 $)

#formel("Undvigelseshastighed",
  $ v_"esc" = sqrt((2 G M)/R) $)

#formel("Schwarzschild-radius",
  tekst: [Radius hvor undvigelseshastigheden er lysets fart (sort hul):],
  $ R_S = (2 G M)/c^2 $)

== Kredsløb

#formel("Fart i cirkelbane",
  tekst: [Tyngdekraften er centripetalkraften, $G M m slash r^2 = m v^2 slash r$:],
  $ v_"orbit" = sqrt((G M)/r) $)

#formel("Omløbstid",
  $ T = 2 pi sqrt(r^3 / (G M)) $)

#formel("Energi i cirkelbane",
  $ E = K + U = -(G M m)/(2 r) $)

#formel("Keglesnit",
  $ alpha / r = 1 + e cos theta $)

#formel("Keplers tredje lov",
  $ T^2 = (4 pi^2)/(G M) a^3 $)

#formel("Fart i perihel og aphel",
  tekst: [Impulsmomentet er bevaret i en ellipsebane:],
  $ r_p v_p = r_a v_a $)

// ======================================================================= 6
= Elektriske ladninger og felter

== Oversigt over notation og enheder
#notation(
  ([Ladning], [$q, Q$], [C]),
  ([Elektrisk felt], [$arrow(E)$], [N/C = V/m]),
  ([Elektrisk kraft], [$arrow(F)$], [N]),
  ([Vakuumpermittivitet], [$epsilon_0$], [C²/(N m²)]),
  ([Coulombs konstant], [$k = 1 slash 4 pi epsilon_0$], [N m²/C²]),
  ([Linjeladningstæthed], [$lambda$], [C/m]),
  ([Fladeladningstæthed], [$sigma$], [C/m²]),
  ([Elementarladning], [$e$], [C]),
)

== Coulombs lov

#formel("Coulombs lov",
  $ arrow(F)_(12)(r) = 1/(4 pi epsilon_0) (q_1 q_2)/r_(12)^2 hat(r)_(12), quad quad 1/(4 pi epsilon_0) = 8.99 dot 10^9 "N m"^2"/C"^2 $)

#formel("Superposition af elektriske kræfter",
  $ arrow(F)(r) = 1/(4 pi epsilon_0) Q sum_(i=1)^N q_i / r_i^2 hat(r)_i $,
  note: [Kræfterne lægges sammen som vektorer – brug komposanter.])

== Elektriske felter

#formel("Elektrisk kraft i et elektrisk felt",
  $ arrow(F) = Q arrow(E) $,
  efter: [En negativ ladning påvirkes af en kraft modsat feltets retning.])

#formel("Elektrisk felt i punktet P",
  $ arrow(E)(P) = 1/(4 pi epsilon_0) sum_(i=1)^N q_i / r_i^2 hat(r)_i $)

#formel("Felt fra en uendelig linje",
  $ arrow(E)(z) = 1/(4 pi epsilon_0) (2 lambda)/z hat(k) $)

#formel("Felt fra en uendelig plan",
  $ arrow(E) = sigma / (2 epsilon_0) hat(k) $,
  efter: [Feltet er konstant, så en ladet partikel får konstant acceleration og beskriver en kasteparabel.])

// ======================================================================= 7
= Elektrisk potential

== Oversigt over notation og enheder
#notation(
  ([Potentiel energi], [$U$], [J]),
  ([Elektrisk potential], [$V$], [V = J/C]),
  ([Spænding], [$Delta V$], [V]),
  ([Elektrisk felt], [$arrow(E)$], [V/m]),
)

== Potentiel energi og potential

#formel("Potentiel energi for to punktladninger",
  $ U(r) = k (q Q)/r = 1/(4 pi epsilon_0) (q Q)/r $,
  efter: [Ens ladninger giver $U > 0$, modsatte ladninger $U < 0$.])

#formel("Arbejde for at samle et system af ladninger",
  $ W_(12 dots N) = k/2 sum_i^N sum_j^N (q_i q_j)/r_(i j) quad "for" i != j $,
  efter: [Dette svarer til summen over alle par af ladninger.])

#formel("Elektrisk potential fra en punktladning",
  $ V = U/q = 1/(4 pi epsilon_0) Q/r $)

#formel("Potential fra flere ladninger",
  tekst: [Potentialet er en skalar, så bidragene lægges blot sammen:],
  $ V = sum_i V_i = 1/(4 pi epsilon_0) sum_i q_i / r_i $)

#formel("Potential fra en kontinuert ladningsfordeling",
  $ V = 1/(4 pi epsilon_0) integral 1/r d q, quad quad d q = lambda d l, quad sigma d A, quad rho d V $)

#formel("Spænding og potentiel energi",
  $ Delta U = q Delta V $,
  efter: [En ladning accelereret gennem spændingen $Delta V$ får $1/2 m v^2 = |q| Delta V$.])

== Elektrisk felt fra potentialet

#formel("Felt som gradient af potentialet",
  $ arrow(E) = -nabla V, quad quad E_x = -(d V)/(d x) $,
  efter: [Feltet peger mod faldende potential. I et uniformt felt er $V = E d$.])

// ======================================================================= 8
= Elektrisk strøm og modstand

== Oversigt over notation og enheder
#notation(
  ([Strøm], [$I$], [A = C/s]),
  ([Drifthastighed], [$v_d$], [m/s]),
  ([Ladningsbærertæthed], [$n$], [m⁻³]),
  ([Strømtæthed], [$J$], [A/m²]),
  ([Resistivitet], [$rho$], [Ω m]),
  ([Konduktivitet], [$sigma$], [(Ω m)⁻¹]),
  ([Modstand], [$R$], [Ω = V/A]),
  ([Effekt], [$P$], [W]),
  ([Elektromotorisk kraft], [$epsilon$], [V]),
)

== Elektrisk strøm

#formel("Gennemsnitlig strøm",
  $ I_"ave" = (Delta Q)/(Delta t), quad quad 1 "A" = 1 "C/s" $)

#formel("Elektrisk strøm",
  $ I = (d Q)/(d t) $,
  efter: [Antallet af elektroner er $N = Q slash e$.])

#formel("Drifthastighed",
  $ v_d = I/(n q A) $)

#formel("Strømtæthed",
  $ J = I/A = n q v_d, quad quad I = integral.double_"areal" arrow(J) dot d arrow(A) $)

== Resistivitet og modstand

#formel("Resistivitet",
  $ arrow(J) = sigma arrow(E), quad quad rho = 1/sigma = E/J $)

#formel("Resistivitetens temperaturafhængighed",
  $ rho = rho_0 [1 + alpha (T - T_0)] $)

#formel("Modstand i en cylindrisk leder",
  $ R = rho L / A $)

#formel("Modstandens temperaturafhængighed",
  $ R = R_0 (1 + alpha Delta T) $)

#formel("Ohms lov",
  $ R equiv V/I, quad quad V = I R $)

#formel("Elektrisk effekt",
  $ P = I V = I^2 R = V^2 / R $)

== Elektromotorisk kraft

#formel("Elektromotorisk kraft (emf)",
  tekst: [Arbejdet udført pr. ladning af en kilde (batteri, generator) for at drive strøm i et kredsløb:],
  $ epsilon = W/q $,
  efter: [På et batteri er emf'en den spænding, der måles, når kredsen ikke er sluttet.])

// ======================================================================= 9
= Magnetiske kræfter og felter

== Oversigt over notation og enheder
#notation(
  ([Magnetfelt], [$arrow(B)$], [T]),
  ([Hastighed], [$arrow(v)$], [m/s]),
  ([Ledningslængde], [$arrow(l)$], [m]),
  ([Magnetisk dipolmoment], [$arrow(mu)$], [A m²]),
  ([Kraftmoment], [$arrow(tau)$], [N m]),
  ([Antal vindinger], [$N$], [–]),
)

== Ladede partikler i magnetfelter

#formel("Lorentzkraften",
  $ arrow(F) = q arrow(v) times arrow(B), quad quad F = q v B sin theta $,
  efter: [Kraften står vinkelret på hastigheden og udfører derfor intet arbejde.])

#formel("Radius af en partikels bane i et magnetfelt",
  $ r = (m v)/(q B) $)

#formel("Omløbstid i et magnetfelt",
  $ T = (2 pi m)/(q B) $,
  efter: [Omløbstiden afhænger ikke af farten.])

#formel("Drifthastighed i krydsede elektriske og magnetiske felter",
  $ v_d = E / B $)

#formel("Hall-spænding",
  $ V = (I B l)/(n e A) = B l v_d $)

#formel("Forholdet mellem ladning og masse i et massespektrometer",
  $ q/m = E/(B B_0 R) $)

#formel("Maksimal fart i et cyclotron",
  $ v_"max" = (q B R)/m $)

== Strømførende ledere og dipoler

#formel("Kraft på en strømførende leder i et uniformt magnetfelt",
  $ arrow(F) = I arrow(l) times arrow(B) $)

#formel("Magnetisk dipolmoment",
  $ arrow(mu) = N I A hat(n) $)

#formel("Kraftmoment på en strømsløjfe",
  $ arrow(tau) = arrow(mu) times arrow(B) $,
  efter: [Dette er princippet bag elektromotoren.])

#formel("Energi af en magnetisk dipol",
  $ U = -arrow(mu) dot arrow(B) $,
  efter: [Arbejdet for at dreje dipolen er $W = Delta U$; en drejning på 180° fra parallel kræver $2 mu B$.])

== Højrehåndsregler
Krydsprodukt $arrow(C) = arrow(A) times arrow(B)$: tommelfingeren i $arrow(A)$'s retning, pegefingeren i $arrow(B)$'s retning; så er $arrow(C)$ i langefingerens retning. Bruges til $arrow(F) = q arrow(v) times arrow(B)$, $arrow(F) = I arrow(l) times arrow(B)$, $arrow(tau) = arrow(r) times arrow(F)$ og $arrow(tau) = arrow(mu) times arrow(B)$.

// ======================================================================= 10
= Magnetfelter fra elektriske strømme

== Oversigt over notation og enheder
#notation(
  ([Vakuumpermeabilitet], [$mu_0$], [T m/A]),
  ([Strøm], [$I$], [A]),
  ([Vindinger pr. længde], [$n$], [m⁻¹]),
  ([Magnetisk susceptibilitet], [$chi$], [–]),
  ([Permeabilitet], [$mu$], [T m/A]),
)

== Biot–Savarts lov

#formel("Vakuumpermeabiliteten",
  $ mu_0 = 4 pi dot 10^(-7) "T m/A" $)

#formel("Bidrag til magnetfeltet fra et strømelement",
  $ d B = mu_0/(4 pi) (I d l sin theta)/r^2 $)

#formel("Biot–Savarts lov",
  $ arrow(B) = mu_0/(4 pi) integral_"ledning" (I d arrow(l) times hat(r))/r^2 $)

== Felter fra typiske strømfordelinger

#formel("Magnetfelt fra en lang, lige leder",
  $ B = (mu_0 I)/(2 pi R) $,
  efter: [Retning: tommelfingeren i strømmens retning, de øvrige fingre i feltets retning.])

#formel("Kraft mellem to parallelle strømførende ledere",
  $ F/l = (mu_0 I_1 I_2)/(2 pi r) $,
  efter: [Strømme i samme retning tiltrækker hinanden; modsatrettede frastøder.])

#formel("Magnetfelt i centrum af en strømsløjfe",
  $ B = (mu_0 I)/(2 R) $)

#formel("Magnetfelt langs aksen af en strømsløjfe",
  $ B = (mu_0 I)/2 R^2/((R^2 + y^2)^(3/2)) $)

#formel("Magnetfelt i en lang, tynd spole",
  $ B = N/L mu_0 I = n mu_0 I $,
  efter: [Retning: de øvrige fingre i strømmens retning, tommelfingeren i feltets retning.])

#formel("Magnetfelt i en toroide",
  $ B = (mu_0 N I)/(2 pi r) $)

== Magnetisme i materialer

#formel("Permeabilitet",
  $ mu = (1 + chi) mu_0 $)

#formel("Spole med kerne",
  $ B = mu n I $,
  efter: [Paramagnetisme: $chi > 0$. Diamagnetisme: $chi < 0$. Ferromagnetisme: $chi >> 0$ (permanent ensretning).])

// ======================================================================= 11
= Elektromagnetisk induktion

== Oversigt over notation og enheder
#notation(
  ([Magnetisk flux], [$Phi_m$], [Wb = T m²]),
  ([Elektromotorisk kraft], [$epsilon$], [V]),
  ([Vinkelhastighed], [$omega$], [rad/s]),
  ([Modstand i kredsen], [$R$], [Ω]),
)

== Faradays og Lenz' love

#formel("Magnetisk flux",
  $ Phi_m = integral_S arrow(B) dot hat(n) d A = B A cos theta $,
  note: [Vinklen $theta$ måles mellem feltet og fladens normal – ikke fladen.])

#formel("Faradays lov",
  tekst: [Den inducerede elektromotoriske kraft er den negative ændring i fluxen pr. tid:],
  $ epsilon = -N (d Phi_m)/(d t) $,
  efter: [Fluxen kan ændres på tre måder: ved at ændre $B$, arealet $A$ eller vinklen $theta$.])

#formel("Induceret strøm",
  $ I = epsilon / R $)

#formel("Lenz' lov",
  tekst: [Den inducerede strøm vil danne et magnetfelt, der modsætter sig ændringen i det eksterne magnetfelt.],
  $ epsilon = -N (d Phi_m)/(d t) quad ("minustegnet") $)

== Bevægelses-emf og generatorer

#formel("Glidende stang",
  tekst: [En ledning med længden $l$ trækkes med farten $v$, så arealet $A = l x$ ændres:],
  $ Phi = B l x, quad quad epsilon = B l v, quad quad I = (B l v)/R $)

#formel("Roterende stang",
  $ epsilon = (B r^2 omega)/2, quad quad P = (B^2 r^4 omega^2)/(4 R) $)

#formel("Induceret elektrisk felt",
  tekst: [Et tidsvarierende magnetfelt inducerer et elektrisk felt, som ikke er konservativt:],
  $ epsilon = integral.cont arrow(E) dot d arrow(l) = -(d Phi)/(d t) $,
  efter: [Ved cirkulær symmetri er $E = epsilon slash (2 pi r)$.])

#formel("Vekselstrømsgenerator",
  tekst: [En spole med $N$ vindinger roterer med vinkelhastigheden $omega$, så $Phi = B A cos(omega t)$:],
  $ epsilon = N B A omega sin(omega t) $,
  note: [Denne formel er fra lærebogen; slides viser kun fluxen.])

// ======================================================================= BILAG
= Bilag: Konstanter og typiske fejl

== Konstanter

#formel("Tyngdeacceleration (DTU-konvention)", $ g = 9.82 "m/s"^2 $)
#formel("Gaskonstanten og Boltzmanns konstant",
  $ R = 8.314 "J/(mol K)", quad k_B = 1.38 dot 10^(-23) "J/K", quad N_A = 6.022 dot 10^(23) "mol"^(-1) $)
#formel("Elektromagnetiske konstanter",
  $ e = 1.602 dot 10^(-19) "C", quad epsilon_0 = 8.854 dot 10^(-12) "C"^2"/(N m"^2")", quad mu_0 = 4 pi dot 10^(-7) "T m/A" $)
#formel("Stefan–Boltzmann og gravitation",
  $ sigma = 5.67 dot 10^(-8) "W m"^(-2) "K"^(-4), quad G = 6.674 dot 10^(-11) "N m"^2"/kg"^2 $)

== Typiske fejl
- *Kelvin:* gaslove, Carnot, entropi og stråling virker ikke i °C.
- *Fortegnet på $Q_c$:* tjek om svarmulighederne bruger fortegn eller størrelser.
- *COP:* køleskab $Q_c slash W$, varmepumpe $Q_h slash W$, og $K_P = K_R + 1$.
- *Molar masse i kg/mol* i $v_"rms"$.
- *$Delta E_"int" = n C_V Delta T$* gælder for alle processer for en idealgas – også isobare.
- *Gravitation:* $r$ måles fra centrum; brug $U = -G M m slash r$ langt fra overfladen.
- *Potential er en skalar* (læg tal sammen); felt og kraft er vektorer.
- *Fluxvinklen* måles til fladens normal.

== Ikke med i efterårets slides
Gauss' lov (kap. 6), kapacitans (kap. 8), Kirchhoffs love og serie-/parallelkobling (kap. 10), induktans (kap. 14), vekselstrømskredsløb (kap. 15) og elektromagnetiske bølger (kap. 16).
