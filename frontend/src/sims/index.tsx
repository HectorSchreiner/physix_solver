import { ComponentType } from "react";

/** Simulation components by id. The catalogue (titles, scenarios) comes from /api/sims. */
export const SIM_COMPONENTS: Record<string, ComponentType<{ preset?: string }>> = {};

export function SimView({ id, preset }: { id: string; preset?: string }) {
  const Comp = SIM_COMPONENTS[id];
  if (!Comp) return <div className="error">Simulation “{id}” is not available in this build.</div>;
  return <Comp key={`${id}:${preset ?? ""}`} preset={preset} />;
}
