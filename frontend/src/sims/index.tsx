import { ComponentType } from "react";
import { CycleTool } from "./Cycle";
import { ProjectileTool } from "./Projectile";
import { ChargesTool } from "./Charges";
import { MagRegionsTool } from "./MagRegions";
import { InductionTool } from "./Induction";
import { WiresTool } from "./Wires";
import { MachinesTool } from "./Machines";
import { HeatCurveTool } from "./HeatCurve";
import { OrbitTool } from "./Orbit";
import { SlidingLoopTool } from "./SlidingLoop";
import { RatioTool, UncertaintyTool } from "./FormulaTools";
import { SeriesTool } from "./Series";
import { EnergyTrackTool } from "./EnergyTrack";
import { GraphAreaTool } from "./GraphArea";
import { CollisionTool } from "./Collision";
import { InertiaTool, PulleyTool } from "./Rotation";
import { ScalesTool } from "./Scales";
import { InclineTool } from "./Incline";
import { MotionTool } from "./Motion";
import { TorqueTool } from "./Torque";
import { FitTool } from "./Fit";

/**
 * The visual tools, each listed under the topics it belongs to (Værktøjer › Simuleringer).
 * `topics: "all"` puts a general tool (ratios, uncertainty) under every topic.
 * Every tool keeps its own state in localStorage (see kit.usePersisted).
 */
export type SimDef = {
  id: string;
  title: string;
  summary: string;
  topics: string[] | "all";
  Component: ComponentType<{ topicId: string }>;
};

export const SIMS: SimDef[] = [
  {
    id: "kredsproces", title: "Kredsprocesbygger",
    summary: "Tegn en kredsproces i et pV-diagram med isobarer, isokorer, isotermer og adiabater. Få fortegn for W, Q, ΔE og ΔS – og med tal: tryk, volumen og temperatur i alle punkter, arbejde, varme, effektivitet og TV/TS-diagrammer.",
    topics: ["first_law", "second_law"], Component: CycleTool,
  },
  {
    id: "kast", title: "Kast-løser",
    summary: "Bevægelse med konstant acceleration: kast, fald og ladede partikler i et lodret elektrisk felt. Giv det, du kender – startfart, vinkel, højder, tid, afstand – og få resten og banen.",
    topics: ["kinematics", "forces", "electric_field", "potential", "gravitation"], Component: ProjectileTool,
  },
  {
    id: "ladninger", title: "Ladningsbræt",
    summary: "Sæt punktladninger på et gitter – som tal eller som multipla af q. Se feltlinjerne, og få felt, potential og kraft i et punkt, kraften på hver ladning og systemets potentielle energi.",
    topics: ["electric_field", "potential"], Component: ChargesTool,
  },
  {
    id: "feltomraader", title: "Feltområder og partikelbane",
    summary: "Tegn områder med magnetfelt ind eller ud af planet (og evt. et elektrisk felt), og send en ladet partikel ind. Se banen, og få radius, omløbstid, hvor og hvornår den forlader området, og hvilken vej den drejer.",
    topics: ["magnetic_force"], Component: MagRegionsTool,
  },
  {
    id: "bt-graf", title: "B(t) → induceret strøm",
    summary: "Tegn magnetfeltet B(t) gennem en sløjfe som en graf. Få den inducerede emf og strøm med fortegn og retning (Lenz) til ethvert tidspunkt – eller giv I(t) og få B(t).",
    topics: ["induction"], Component: InductionTool,
  },
  {
    id: "ledere", title: "Lederbræt",
    summary: "Sæt lange lige ledere med strøm ind eller ud af papiret. Få magnetfeltet i et punkt, kraften pr. meter på hver leder, og den strøm der giver B = 0 – plus kraften på en strømsløjfe ved en lang leder.",
    topics: ["magnetic_sources", "magnetic_force"], Component: WiresTool,
  },
  {
    id: "maskiner", title: "Maskinediagram",
    summary: "Motorer, køleskabe og varmepumper mellem reservoirer – alene eller koblet efter hinanden. Skriv det, du kender, på pilene, og få resten, Carnot-grænsen og om maskinen overhovedet kan findes.",
    topics: ["second_law"], Component: MachinesTool,
  },
  {
    id: "varmekurve", title: "Varmekurve",
    summary: "Opvarm eller afkøl et stof gennem dets faseovergange med en konstant effekt – også i en fryser. Få varme og tid for hvert trin, og se temperaturen som funktion af tiden.",
    topics: ["heat", "second_law"], Component: HeatCurveTool,
  },
  {
    id: "bane", title: "Banetegner",
    summary: "Tegn en ellipse- eller cirkelbane ud fra mindste og største afstand. Træk satellitten rundt og aflæs afstand, fart og retning – og banens omløbstid, energi og impulsmoment.",
    topics: ["gravitation"], Component: OrbitTool,
  },
  {
    id: "sloejfe", title: "Sløjfe gennem et felt",
    summary: "En rektangulær sløjfe trækkes med konstant fart ind i et magnetfelt, igennem og ud igen. Se fluxen, den inducerede strøm og den bremsende kraft som funktion af tiden – med retning efter Lenz' lov.",
    topics: ["induction"], Component: SlidingLoopTool,
  },
  {
    id: "energibane", title: "Energiregnskab",
    summary: "Byg en bane af punkter med højder, friktion og fjedre. Se farten og energien i hvert punkt, hvor meget der bliver til varme – og hvor legemet stopper, hvis det ikke når frem.",
    topics: ["energy"], Component: EnergyTrackTool,
  },
  {
    id: "grafareal", title: "Graf-areal",
    summary: "Tegn kraften som en graf over vejen eller tiden. Arealet giver arbejdet eller kraftstødet – og med en masse farten bagefter.",
    topics: ["energy", "momentum"], Component: GraphAreaTool,
  },
  {
    id: "stoed", title: "Stød",
    summary: "To legemer støder sammen på en linje – elastisk, uelastisk eller derimellem – eller i planen, hvor de hænger sammen. Hastigheder, impuls og energitab før og efter.",
    topics: ["momentum"], Component: CollisionTool,
  },
  {
    id: "inertimoment", title: "Inertimomentbygger",
    summary: "Sæt et legeme sammen af skiver, ringe, stænger, punktmasser og huller i afstanden d fra aksen. Steiners sætning giver det samlede inertimoment.",
    topics: ["rotation"], Component: InertiaTool,
  },
  {
    id: "trisse", title: "Trisse og lod",
    summary: "En snor over en trisse med masse: ét lod, to lodder eller en klods på et bord. Acceleration, snorkræfter, og fart og vinkelhastighed efter et fald.",
    topics: ["rotation"], Component: PulleyTool,
  },
  {
    id: "skraaplan", title: "Skråplan og friktion",
    summary: "Frit-legeme-diagram for en klods på et vandret eller skråt plan med statisk og kinetisk friktion og vilkårlig trækkraft – samt to klodser oven på hinanden.",
    topics: ["forces"], Component: InclineTool,
  },
  {
    id: "bevaegelse", title: "Bevægelsesgrafer og mødepunkt",
    summary: "Stykvis 1D-bevægelse ud fra a(t) eller v(t) med synkrone grafer for x(t), v(t) og a(t) – samt to legemer langs samme akse med eksakt mødetid og mødepunkt.",
    topics: ["kinematics"], Component: MotionTool,
  },
  {
    id: "kraftmoment", title: "Kraftmoment og impulsmoment",
    summary: "Vilkårlige kræfter i planen omkring et drejepunkt: kraftmoment, ligevægt, vinkelacceleration og reaktionskraft – samt impulsmomentbevarelse ved rotationsstød.",
    topics: ["rotation"], Component: TorqueTool,
  },
  {
    id: "regression", title: "Lineær regression og linearisering",
    summary: "Indsæt måledata (x, y og evt. δy), linearisér (y², x², 1/x, log-log potenslov eller eksponentiel), og få hældning, skæring, usikkerheder, R² og graf.",
    topics: ["uncertainty"], Component: FitTool,
  },
  {
    id: "dimensioner", title: "Dimensionsanalyse",
    summary: "Skriv modellens variable med enheder. Få dimensionsmatricen, de naturlige skalaer for masse, længde og tid, dimensionsløse grupper – og tjek dit eget udtryk.",
    topics: "all", Component: ScalesTool,
  },
  {
    id: "maaleserie", title: "Måleserie",
    summary: "Indsæt gentagne målinger og få middelværdi, spredning, usikkerheden på middelværdien og resultatet afrundet efter reglerne – og standardscoren mod en kendt værdi eller en anden måleserie.",
    topics: ["uncertainty"], Component: SeriesTool,
  },
  {
    id: "forhold", title: "Forholdsregner",
    summary: "Vælg en formel, og gang størrelserne med faktorer (dobbelt længde, halv diameter …). Se hvor mange gange svaret ændres – eksakt, når formlen er et produkt.",
    topics: "all", Component: RatioTool,
  },
  {
    id: "usikkerhed", title: "Usikkerhedsberegner",
    summary: "Vælg en formel og skriv de relative usikkerheder på målingerne. Få usikkerheden på svaret – uafhængige usikkerheder lagt sammen i kvadrat, og det værste tilfælde.",
    topics: "all", Component: UncertaintyTool,
  },
];

export const simsFor = (topicId: string) => SIMS.filter((s) => s.topics === "all" || s.topics.includes(topicId));
