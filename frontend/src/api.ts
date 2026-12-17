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
  /** Worked solutions of real exam questions that use this formula (planned; none are written yet). */
  exam_examples?: ExamExample[];
};

export type ExamExample = { set: string; question: number; title: string };

export type DataTable = { title: string; columns: string[]; rows: string[][] };

export type Topic = Omit<TopicSummary, "n_formulas" | "groups"> & {
  groups: { id: string; title: string }[];
  quantities?: Quantity[];
  exercises?: Exercise[];
  tables?: Record<string, DataTable>;
  processes?: Process[];
  formulas: TopicFormula[];
};

export const topicsApi = {
  list: () => request<TopicSummary[]>("/api/topics"),
  get: (id: string) => request<Topic>(`/api/topics/${id}`),
};

// ---------------------------------------------------------------- calculator and converter

export type CalcVar = { name: string; q?: string; sym: string; label: string; unit: string; delta?: boolean; default?: string };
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
export type UncContribution = {
  name: string; q: string; sym: string; label: string; delta: number; display: string; share_pct: number;
};
export type Derived = {
  q: string; sym: string; label: string; display: string;
  formula_id: string | null; formula: string; topic_id?: string; uses: string[]; // null: given by the process
  steps: { text: string; latex: string }[];
  contributions?: UncContribution[];
  unc_max_display?: string;
};
export type ExploreResult = {
  derived: Derived[];
  hints: {
    formula_id: string;
    formula: string;
    topic_id?: string;
    missing: { sym: string; label: string }[];
    need: { q: string; sym: string; label: string; common: { label: string; value: string }[] } | null;
    gives: { q: string; sym: string; label: string } | null;
  }[];
  target_found: boolean;
  warnings: { q: string; text: string }[];
  process_needed?: boolean; // the topic has process formulas, but no process was chosen
};
export type Process = { id: string; name: string; implies?: Record<string, string> };

export const exploreApi = {
  run: (topic: string, body: { known: Record<string, string>; target?: string; process?: string }) =>
    request<ExploreResult>(`/api/topics/${topic}/explore`, { method: "POST", body: JSON.stringify(body) }),
  runMany: (topics: string[], body: { known: Record<string, string>; target?: string; process?: string }) =>
    request<ExploreResult>("/api/explore", { method: "POST", body: JSON.stringify({ topics, ...body }) }),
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

// ---------------------------------------------------------------- visual tools (Værktøjer › Simuleringer)

export const toolsApi = {
  cycle: <T,>(body: unknown) => request<T>("/api/tools/cycle", { method: "POST", body: JSON.stringify(body) }),
  projectile: <T,>(body: unknown) => request<T>("/api/tools/projectile", { method: "POST", body: JSON.stringify(body) }),
  machines: <T,>(body: unknown) => request<T>("/api/tools/machines", { method: "POST", body: JSON.stringify(body) }),
  ratio: <T,>(body: unknown) => request<T>("/api/tools/ratio", { method: "POST", body: JSON.stringify(body) }),
  uncertainty: <T,>(body: unknown) => request<T>("/api/tools/uncertainty", { method: "POST", body: JSON.stringify(body) }),
  scales: <T,>(body: unknown) => request<T>("/api/tools/scales", { method: "POST", body: JSON.stringify(body) }),
};

export const unitsApi = {
  dimension: (text: string) =>
    request<{ dim: string | null; has_number: boolean }>("/api/units/dimension", { method: "POST", body: JSON.stringify({ text }) }),
};

// ---------------------------------------------------------------- exam sets (kept only on this computer)

export type ExamSetSummary = {
  id: string; title: string; filename: string; pages: number;
  n_questions: number; n_answered: number; n_checked: number; n_right: number; opened_at: number;
};
/** A question the student cut out (page + box + crop image) or just numbered (no cut-out). */
export type ExamQuestion = {
  n: number; title: string;
  page: number | null; box: [number, number, number, number] | null; crop: string | null;
  images?: string[]; // screenshots pasted or dropped onto the page
};
export type Draft = { id: string; title: string; text: string; question?: number | null };
export type SolverRow = { q: string; value: string; unit?: string };
export type SolverResult = { q: string; sym: string; label: string; display: string };
export type SolverSession = { rows: SolverRow[]; target: string; process?: string; results?: SolverResult[]; attached?: boolean };
/** A unit conversion: quantity id (see Converter), the value with unit, the target unit. */
export type ConvState = { q: string; from: string; to: string };
/** One block of a page: text (markdown with $math$ and ![](images)), or a tool that lives on the page. */
export type Block =
  | { id: string; kind: "text"; text: string }
  | { id: string; kind: "solver"; session: SolverSession }
  | { id: string; kind: "convert"; conv: ConvState }
  /** A formula pinned at the top of the page, with the values you typed for its symbols (calc var → "2,0 kg"). */
  | { id: string; kind: "formula"; topic: string; formula: string; values: Record<string, string> }
  /** A simulator (Værktøjer › Simuleringer) on the page, with its own settings (persisted key → value). */
  | { id: string; kind: "sim"; topic: string; sim: string; state: Record<string, unknown> };
export type ExamWork = {
  answers: Record<string, string>; keys: Record<string, string>; notes: Record<string, string>;
  texts: Record<string, string>; topics: Record<string, string[]>; solver: Record<string, SolverSession>;
  pages: Record<string, Block[]>; // "q:7" or "d:<id>" → the page's blocks (texts/notes/solver are the older fields)
  drafts: Draft[]; opened: number[];
  tabs: string[]; active: string | null; saved_at: number | null;
};
export type ExamSet = {
  id: string; title: string; filename: string; pages: number;
  questions: ExamQuestion[]; work: ExamWork;
};
export type Box = [number, number, number, number];
export type AnalyzeOption = {
  letter: string; text: string; sym: string | null; value: string | null;
  matched: boolean; match_label: string | null;
};
export type AnalyzeResult = {
  question_text: string;
  answer_text: string;
  topics: { id: string; title: string; score: number }[];
  chosen_topics: string[];
  rows: SolverRow[];
  options: AnalyzeOption[];
  derived_count: number;
  sim?: { id: string; title: string; topic: string } | null;
  warnings: string[];
};

export type BruteforceMatch = {
  letter: string;
  option_text: string;
  formula_id: string;
  formula: string;
  topic_id: string;
  topic_title: string;
  in_page_topic: boolean;
  unknown_sym: string;
  unknown_label: string;
  computed_display: string;
  rel_error_pct: number;
  used_count: number;
  assignment: { sym: string; label: string; value: string; via?: string | null }[];
  steps: { text: string; latex: string }[];
};
export type BruteforceResult = {
  matches: BruteforceMatch[];
  checked_formulas: number;
  note: string | null;
};

export const examsetsApi = {
  list: () => request<ExamSetSummary[]>("/api/examsets"),
  open: (file: File) =>
    request<{ id: string }>("/api/examsets", {
      method: "POST",
      body: file,
      headers: { "Content-Type": "application/pdf", "X-Filename": encodeURIComponent(file.name) },
    }),
  blank: (title = "") =>
    request<{ id: string }>("/api/examsets/blank", { method: "POST", body: JSON.stringify({ title }) }),
  get: (id: string) => request<ExamSet>(`/api/examsets/${id}`),
  save: (id: string, work: Omit<ExamWork, "saved_at">) =>
    request<ExamWork>(`/api/examsets/${id}/work`, { method: "PUT", body: JSON.stringify(work) }),
  addQuestion: (id: string, q: { n?: number; title?: string; page?: number; box?: Box }) =>
    request<ExamQuestion>(`/api/examsets/${id}/questions`, { method: "POST", body: JSON.stringify(q) }),
  updateQuestion: (id: string, n: number, q: { n?: number; title?: string; page?: number; box?: Box; clear_box?: boolean }) =>
    request<ExamQuestion>(`/api/examsets/${id}/questions/${n}`, { method: "PATCH", body: JSON.stringify(q) }),
  analyzeQuestion: (id: string, n: number, body: { question_box?: Box; answer_box?: Box; topic_ids?: string[] } = {}) =>
    request<AnalyzeResult>(`/api/examsets/${id}/questions/${n}/analyze`, { method: "POST", body: JSON.stringify(body) }),
  matchOptions: (options: AnalyzeOption[], results: { q: string; label: string; display: string }[]) =>
    request<{ options: AnalyzeOption[] }>("/api/analyze/match", { method: "POST", body: JSON.stringify({ options, results }) }),
  bruteforce: (body: { rows: SolverRow[]; options: AnalyzeOption[]; topics: string[]; search_all_topics?: boolean }) =>
    request<BruteforceResult>("/api/analyze/bruteforce", { method: "POST", body: JSON.stringify(body) }),
  addImage: (id: string, n: number, image: Blob) =>
    request<ExamQuestion>(`/api/examsets/${id}/questions/${n}/images`, {
      method: "POST", body: image, headers: { "Content-Type": image.type || "application/octet-stream" },
    }),
  deleteImage: (id: string, n: number, name: string) =>
    request<ExamQuestion>(`/api/examsets/${id}/questions/${n}/images/${name}`, { method: "DELETE" }),
  deleteQuestion: (id: string, n: number) =>
    request<{ ok: boolean }>(`/api/examsets/${id}/questions/${n}`, { method: "DELETE" }),
  rename: (id: string, title: string) =>
    request<ExamSet>(`/api/examsets/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  reset: (id: string) => request<ExamWork>(`/api/examsets/${id}/reset`, { method: "POST" }),
  remove: (id: string) => request<{ ok: boolean }>(`/api/examsets/${id}`, { method: "DELETE" }),
  img: (id: string, name: string) => `/api/examsets/${id}/img/${name}`,
};
