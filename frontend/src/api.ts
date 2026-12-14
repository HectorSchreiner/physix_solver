// Thin typed client for the local FastAPI backend. Everything is same-origin; no external requests.

export type InputSpec = {
  name: string;
  label: string;
  unit: string;
  default: unknown;
  kind: "number" | "text" | "expr" | "choice" | "list" | "table" | "bool";
  choices: string[] | null;
  columns: { name: string; label: string; kind?: string; choices?: string[]; unit?: string }[] | null;
  help: string;
  optional: boolean;
};

export type SolverSchema = {
  id: string;
  category: string;
  title: string;
  description: string;
  inputs: InputSpec[];
  refs: string[];
  questions?: QuestionSummary[];
};

export type Category = {
  id: string;
  title: string;
  summary: string;
  courses: string[];
  n_solvers: number;
  n_questions: number;
  n_formulas: number;
  n_sims: number;
};

export type Formula = { id: string; category: string; name: string; equation: string; latex: string; symbols: Record<string, string>; use: string };

export type Sim = {
  id: string;
  category: string;
  title: string;
  summary: string;
  kind: "simulation" | "guide";
  presets: { id: string; title: string }[];
  solvers: string[];
};

export type QuestionSummary = {
  ref: string;
  exam: string;
  n: number;
  title: string;
  category: string;
  type: "single" | "multi";
  solver?: string;
  answer?: string[] | null;
};

export type Question = QuestionSummary & {
  text: string;
  options: Record<string, string>;
  match_options: Record<string, string>;
  statements?: Record<string, string>;
  params?: Record<string, unknown>;
  match?: string[];
  tol?: number;
  suggested?: string[];
  explanation?: string;
  answer_note?: string;
  figure?: string;
  page?: number;
};

export type CategoryDetail = Category & {
  explanation: string;
  solvers: SolverSchema[];
  formulas: Formula[];
  sims: Sim[];
  questions: QuestionSummary[];
};

export type Exam = { id: string; title: string; course: string; date: string; duration: string; notes?: string; n_questions: number; questions?: Question[] };

export type ResultValue = {
  name: string;
  label: string;
  value: unknown;
  unit: string;
  uncertainty: number | null;
  latex: string;
  kind: "number" | "list" | "expr" | "text";
  display: string;
};

export type OptionScore = { letter: string; text: string; error: number | null; target: string };

export type SolveResult = {
  steps: { text: string; latex: string }[];
  values: ResultValue[];
  tables: { title: string; columns: string[]; rows: string[][] }[];
  warnings: string[];
  match?: { selected: string[]; scores: OptionScore[]; method: string };
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = (await res.json()).detail ?? detail;
    } catch {
      /* not JSON */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return res.json();
}

export const api = {
  categories: () => request<Category[]>("/api/categories"),
  category: (id: string) => request<CategoryDetail>(`/api/categories/${id}`),
  solvers: () => request<SolverSchema[]>("/api/solvers"),
  solver: (id: string) => request<SolverSchema>(`/api/solvers/${id}`),
  formulas: () => request<Formula[]>("/api/formulas"),
  sims: () => request<Sim[]>("/api/sims"),
  sim: (id: string) => request<Sim>(`/api/sims/${id}`),
  exams: () => request<Exam[]>("/api/exams"),
  exam: (id: string) => request<Exam>(`/api/exams/${id}`),
  question: (exam: string, n: number | string) => request<Question>(`/api/questions/${exam}/q${n}`),
  search: (q: string) =>
    request<{ solvers: SolverSchema[]; questions: QuestionSummary[]; formulas: Formula[]; sims: Sim[] }>(`/api/search?q=${encodeURIComponent(q)}`),
  solve: (body: {
    solver: string;
    params: Record<string, unknown>;
    options?: Record<string, string>;
    statements?: Record<string, string>;
    targets?: string[];
    multi?: boolean;
    tol?: number;
  }) => request<SolveResult>("/api/solve", { method: "POST", body: JSON.stringify(body) }),
  symbols: (equations: string[]) => request<string[]>("/api/equations/symbols", { method: "POST", body: JSON.stringify(equations) }),
  solveEquations: (body: {
    equations: string[];
    knowns: Record<string, string>;
    unknowns: string[];
    use_constants: boolean;
    positive_only: boolean;
    options?: Record<string, string>;
    multi?: boolean;
  }) => request<SolveResult>("/api/equations/solve", { method: "POST", body: JSON.stringify(body) }),
};

export function questionLink(ref: string): string {
  const [exam, q] = ref.split("/");
  return `/exams/${exam}/${q.replace("q", "")}`;
}

// ---------------------------------------------------------------- topics (overemner)

export type TopicSummary = {
  id: string;
  order: number;
  title: string;
  summary: string;
  n_formulas: number;
  groups: string[];
};

export type TopicSymbol = { sym: string; name: string; unit: string };

export type TopicFormula = {
  id: string;
  group: string;
  name: string;
  latex: string;
  summary: string;
  symbols: TopicSymbol[];
  use_when?: string[];
  steps?: string[];
  example?: FormulaExample;
  table?: string;
  calc?: FormulaCalc;
};

export type DataTable = { title: string; columns: string[]; rows: string[][] };

export type Topic = Omit<TopicSummary, "n_formulas" | "groups"> & {
  groups: { id: string; title: string }[];
  quantities?: Quantity[];
  exercises?: Exercise[];
  tables?: Record<string, DataTable>;
  formulas: TopicFormula[];
};

export const topicsApi = {
  list: () => request<TopicSummary[]>("/api/topics"),
  get: (id: string) => request<Topic>(`/api/topics/${id}`),
};

// ---------------------------------------------------------------- calculator and converter

export type CalcVar = { name: string; sym: string; label: string; unit: string; delta?: boolean; default?: string };
export type FormulaCalc = { equation: string; vars: CalcVar[] };
export type CalcResult = {
  unknown: string;
  label: string;
  value: number;
  unit: string;
  display: string;
  steps: { text: string; latex: string }[];
};
export type ConvertResult = { value: number; unit: string; display: string };

export const calcApi = {
  solve: (topic: string, formula: string, body: { unknown: string; values: Record<string, string>; unit?: string }) =>
    request<CalcResult>(`/api/topics/${topic}/formulas/${formula}/solve`, { method: "POST", body: JSON.stringify(body) }),
  convert: (body: { value: string; to: string; delta?: boolean }) =>
    request<ConvertResult>("/api/convert", { method: "POST", body: JSON.stringify(body) }),
};

// ---------------------------------------------------------------- task solver

export type Quantity = {
  id: string; sym: string; label: string; unit: string;
  delta?: boolean; const?: string; material?: boolean;
  dim?: string | null; common?: { label: string; value: string }[]; range?: [number, number];
};
export type Derived = {
  q: string; sym: string; label: string; display: string;
  formula_id: string; formula: string; uses: string[];
  steps: { text: string; latex: string }[];
};
export type ExploreResult = {
  derived: Derived[];
  hints: {
    formula_id: string;
    formula: string;
    missing: { sym: string; label: string }[];
    need: { q: string; sym: string; label: string; common: { label: string; value: string }[] } | null;
    gives: { q: string; sym: string; label: string } | null;
  }[];
  target_found: boolean;
  warnings: { q: string; text: string }[];
};

export const exploreApi = {
  run: (topic: string, body: { known: Record<string, string>; target?: string }) =>
    request<ExploreResult>(`/api/topics/${topic}/explore`, { method: "POST", body: JSON.stringify(body) }),
};

export type Exercise = {
  id: string; title: string; type: "single" | "multi"; text: string; note?: string;
  options: Record<string, string>;
  answer?: string[]; // shown only after the student checks their choice
  explanation?: string;
};

export type ExampleChoice = { label: string; value: string; hint?: string };
export type FormulaExample = {
  text: string; // sentence with {var} placeholders
  find: string; // the calc variable the example asks for
  unit?: string; // unit for the answer
  inputs: Record<string, { value?: string; default?: string; choices?: ExampleChoice[] }>;
};

export const unitsApi = {
  dimension: (text: string) =>
    request<{ dim: string | null; has_number: boolean }>("/api/units/dimension", { method: "POST", body: JSON.stringify({ text }) }),
};
