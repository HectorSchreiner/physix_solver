import type { SolverSchema } from "../api";

type Params = Record<string, unknown>;

export type MatchConfig = {
  options?: Record<string, string>;
  statements?: Record<string, string>;
  targets?: string[];
  multi?: boolean;
  tol?: number;
  answer?: string[] | null;
};

/** Auto-generated form for one solver + result display + optional option matching. */
export function SolverPanel(_props: {
  schema: SolverSchema;
  preset?: Params;
  match?: MatchConfig;
  displayOptions?: Record<string, string>;
}) {
  return null;
}

/** Parse "A: ..., B: ..." option text into {letter: text}. */
export function parseOptions(_text: string): Record<string, string> {
  throw new Error("not implemented");
}
