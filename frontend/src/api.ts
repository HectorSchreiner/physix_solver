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
};

export type Formula = { id: string; category: string; name: string; equation: string; latex: string; symbols: Record<string, string> };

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
  exams: () => request<Exam[]>("/api/exams"),
  exam: (id: string) => request<Exam>(`/api/exams/${id}`),
  question: (exam: string, n: number | string) => request<Question>(`/api/questions/${exam}/q${n}`),
  search: (q: string) =>
    request<{ solvers: SolverSchema[]; questions: QuestionSummary[]; formulas: Formula[] }>(`/api/search?q=${encodeURIComponent(q)}`),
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
