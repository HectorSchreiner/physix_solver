import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { Block } from "../api";
import { SIMS } from "./index";
import { SimStore, SimStoreContext } from "./kit";

export type SimBlock = Extract<Block, { kind: "sim" }>;
export const isSimBlock = (b: Block): b is SimBlock => b.kind === "sim";

/** The simulators placed on a page (a draft or a question), each with its own settings saved in the page. */
export function SimBlocks({ sims, onChange }: { sims: SimBlock[]; onChange: (sims: SimBlock[]) => void }) {
  const latest = useRef(sims);
  latest.current = sims;
  if (!sims.length) return null;
  const update = (b: SimBlock) => onChange(latest.current.map((x) => (x.id === b.id ? b : x)));
  const remove = (id: string) => onChange(latest.current.filter((x) => x.id !== id));
  return (
    <div className="page-sims">
      {sims.map((b) => <OneSim key={b.id} block={b} onChange={update} onRemove={() => remove(b.id)} />)}
    </div>
  );
}

function OneSim({ block, onChange, onRemove }: { block: SimBlock; onChange: (b: SimBlock) => void; onRemove: () => void }) {
  const def = SIMS.find((s) => s.id === block.sim);
  // the settings as last written: several values can change in one go (one call per remembered key)
  const state = useRef(block.state);
  state.current = block.state;
  const blockRef = useRef(block);
  blockRef.current = block;
  const store = useMemo<SimStore>(() => ({
    get: (k) => state.current[k],
    set: (k, v) => {
      if (JSON.stringify(state.current[k]) === JSON.stringify(v)) return;
      state.current = { ...state.current, [k]: v };
      onChangeRef.current({ ...blockRef.current, state: state.current });
    },
  }), []);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  return (
    <section className="page-sim" aria-label={def?.title ?? "Simulering"}>
      <header className="page-sim-head">
        <span className="page-sim-title">{def?.title ?? "Ukendt simulering"}</span>
        <Link className="link-btn" to={`/vaerktoejer/${block.topic}/sim-${block.sim}`}>Åbn i Værktøjer</Link>
        <button type="button" className="icon-btn pin-x" aria-label={`Fjern ${def?.title ?? "simuleringen"} fra siden`} title="Fjern fra siden" onClick={onRemove}>×</button>
      </header>
      {def ? (
        <SimStoreContext.Provider value={store}>
          <def.Component topicId={block.topic} />
        </SimStoreContext.Provider>
      ) : <p className="muted small">Simuleringen findes ikke længere.</p>}
    </section>
  );
}
