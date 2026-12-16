import { KeyboardEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExamSetSummary, examsetsApi } from "../api";
import { LockIcon, setInitials, useExamOpener } from "./ExamOpen";

/*
 * The File menu, as in Word: a full-window view with a rail (Start, Ny, Åbn | Info, Gem, Omdøb, Luk)
 * and the chosen view to the right. The home page shows the same exam list (ExamStart) without the rail.
 */

export type FileView = "start" | "ny" | "aabn" | "info";

/** The open exam set, when the menu is opened from inside one. */
export type CurrentSet = {
  id: string; title: string; filename: string; pages: number;
  questions: number; answered: number; checked: number; right: number; drafts: number;
  dirty: boolean; saving: boolean; savedAt?: number;
  save: () => Promise<void>; rename: (title: string) => Promise<void>;
};

// ------------------------------------------------------------------------------------------- helpers

export function formatWhen(ts: number): string {
  const d = new Date(ts * 1000);
  const today = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(today) - day(d)) / 86400000);
  const hm = d.toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
  if (diff === 0) return `I dag ${hm}`;
  if (diff === 1) return `I går ${hm}`;
  return d.toLocaleDateString("da-DK", { day: "numeric", month: "short" });
}

function groupOf(ts: number): string {
  const w = formatWhen(ts);
  return w.startsWith("I dag") ? "I dag" : w.startsWith("I går") ? "I går" : "Tidligere";
}

function progress(s: ExamSetSummary): string {
  if (!s.n_questions) return "Ingen opgaver endnu";
  const base = `${s.n_answered} af ${s.n_questions} besvaret`;
  return s.n_checked ? `${base} · ${s.n_right}/${s.n_checked} rigtige` : base;
}

function useSets() {
  const [sets, setSets] = useState<ExamSetSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    examsetsApi.list().then((s) => { setSets(s); setError(null); }).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(reload, [reload]);
  return { sets, error, reload };
}

// ------------------------------------------------------------------------------------- confirm dialog

export type Ask = { title: string; text: string; ok: string; danger?: boolean; extra?: { label: string; run: () => void }; run: () => void };

export function Confirm({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>("button")?.focus(); }, []);
  return (
    <div className="fm-confirm-backdrop" onMouseDown={onClose}>
      <div className="fm-confirm" role="alertdialog" aria-modal aria-labelledby="fm-confirm-title" ref={ref}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
        <h2 id="fm-confirm-title">{ask.title}</h2>
        <p>{ask.text}</p>
        <div className="fm-confirm-actions">
          <button type="button" className={`btn${ask.danger ? " btn--danger" : " btn--primary"}`}
            onClick={() => { onClose(); ask.run(); }}>{ask.ok}</button>
          {ask.extra ? <button type="button" className="btn" onClick={() => { onClose(); ask.extra!.run(); }}>{ask.extra.label}</button> : null}
          <button type="button" className="btn" onClick={onClose}>Annuller</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------- new: the two tiles

function NewTiles({ onBlank, onPdf }: { onBlank: () => void; onPdf: () => void }) {
  return (
    <div className="fm-tiles">
      <button type="button" className="fm-tile" onClick={onBlank}>
        <span className="fm-tile-art fm-tile-art--paper" aria-hidden>
          <span style={{ width: "60%", height: 6 }} /><span /><span style={{ width: "90%" }} /><span style={{ width: "70%" }} />
        </span>
        <span className="fm-tile-label">Tom eksamen</span>
        <span className="fm-tile-hint">På papir: én side pr. opgave</span>
      </button>
      <button type="button" className="fm-tile" onClick={onPdf}>
        <span className="fm-tile-art fm-tile-art--pdf" aria-hidden>
          <PdfPlusIcon /><span className="fm-tile-drop">eller træk en PDF hertil</span>
        </span>
        <span className="fm-tile-label">Åbn PDF …</span>
        <span className="fm-tile-hint">Klip opgaverne ud af sættet</span>
      </button>
    </div>
  );
}

// ------------------------------------------------------------------------------------ the list of sets

function SetList({ sets, currentId, grouped, limit, onOpen, onChanged, guard, query }: {
  sets: ExamSetSummary[]; currentId?: string; grouped: boolean; limit?: number; query: string;
  onOpen: (id: string) => void; onChanged: (deletedId?: string) => void; guard: (a: Ask) => void;
}) {
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const shown = sets.filter((s) => !q || `${s.title} ${s.filename}`.toLowerCase().includes(q)).slice(0, limit ?? sets.length);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu]);

  const rename = (s: ExamSetSummary, t: string) => {
    setRenaming(null);
    if (!t.trim() || t.trim() === s.title) return;
    examsetsApi.rename(s.id, t.trim()).then(() => onChanged()).catch((e: Error) => setError(e.message));
  };
  const reset = (s: ExamSetSummary) => guard({
    title: `Nulstil «${s.title}»?`, ok: "Nulstil svar", danger: true,
    text: "Dine svar, facit og kladder slettes, så du kan regne sættet forfra. De udklippede opgaver bliver.",
    run: () => examsetsApi.reset(s.id).then(() => onChanged()).catch((e: Error) => setError(e.message)),
  });
  const remove = (s: ExamSetSummary) => guard({
    title: `Slet «${s.title}»?`, ok: "Slet", danger: true,
    text: "Sættet og alt dit arbejde slettes fra denne computer. Det kan ikke fortrydes.",
    run: () => examsetsApi.remove(s.id).then(() => onChanged(s.id)).catch((e: Error) => setError(e.message)),
  });

  if (!shown.length) {
    return <p className="fm-empty">{q ? `Intet eksamenssæt passer til «${query.trim()}».` : "Ingen eksamenssæt endnu. Start med et af dem ovenfor."}</p>;
  }

  const rows = (list: ExamSetSummary[]) => list.map((s) => {
    const pct = s.n_questions ? Math.round((100 * s.n_answered) / s.n_questions) : 0;
    const paper = !s.pages;
    return (
      <li key={s.id} className={`fm-row${s.id === currentId ? " is-current" : ""}${menu === s.id ? " is-menu" : ""}`}>
        <span className={`fm-icon${paper ? " fm-icon--paper" : ""}`} aria-hidden>{setInitials(s.title)}</span>
        {renaming === s.id ? (
          <input className="fm-rename" defaultValue={s.title} autoFocus aria-label="Nyt navn"
            onBlur={(e) => rename(s, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") rename(s, (e.target as HTMLInputElement).value);
              if (e.key === "Escape") { e.stopPropagation(); setRenaming(null); }
            }} />
        ) : (
          <button type="button" className="fm-row-main" onClick={() => onOpen(s.id)}>
            <span className="fm-row-title">{s.title}{s.id === currentId ? <span className="fm-row-badge">Åben</span> : null}</span>
            <span className="fm-row-file">{paper ? "Papir · ingen PDF" : s.filename}</span>
          </button>
        )}
        <span className="fm-row-prog">
          {progress(s)}
          <span className="meter" aria-hidden><span style={{ width: `${pct}%` }} /></span>
        </span>
        <span className="fm-row-when">{formatWhen(s.opened_at)}</span>
        <span className="fm-row-more" onMouseDown={(e) => e.stopPropagation()}>
          <button type="button" className="icon-btn" aria-label={`Flere handlinger for ${s.title}`} aria-haspopup="menu"
            aria-expanded={menu === s.id} onClick={() => setMenu(menu === s.id ? null : s.id)}>⋯</button>
          {menu === s.id ? (
            <div className="pop-menu fm-row-menu" role="menu"
              onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setMenu(null); } }}>
              <button type="button" role="menuitem" autoFocus onClick={() => { setMenu(null); onOpen(s.id); }}>Åbn</button>
              <button type="button" role="menuitem" onClick={() => { setMenu(null); setRenaming(s.id); }}>Omdøb …</button>
              <button type="button" role="menuitem" onClick={() => { setMenu(null); reset(s); }}>Nulstil svar …</button>
              <div className="pop-menu-sep" />
              <button type="button" role="menuitem" className="danger" onClick={() => { setMenu(null); remove(s); }}>Slet …</button>
            </div>
          ) : null}
        </span>
      </li>
    );
  });

  const groups = grouped
    ? ["I dag", "I går", "Tidligere"].map((g) => ({ g, list: shown.filter((s) => groupOf(s.opened_at) === g) })).filter((x) => x.list.length)
    : [{ g: "", list: shown }];
  return (
    <>
      {error ? <p className="save-error" role="alert">{error}</p> : null}
      {groups.map(({ g, list }) => (
        <section key={g || "all"} className="fm-group" aria-label={g || "Eksamenssæt"}>
          {g ? <h3 className="fm-group-label">{g}</h3> : null}
          <ul className="fm-list">{rows(list)}</ul>
        </section>
      ))}
    </>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="fm-search">
      <svg className="icon" viewBox="0 0 16 16" aria-hidden><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      <input value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape" && value) { e.stopPropagation(); onChange(""); } }} />
    </label>
  );
}

// ------------------------------------------------------------------------------- the home page's part

/** The exam part of the home page: the two "Ny" tiles and the recent sets, as on the File menu's Start. */
export function ExamStart({ onShowAll }: { onShowAll: () => void }) {
  const nav = useNavigate();
  const { pick } = useExamOpener();
  const { sets, error, reload } = useSets();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const blank = () => examsetsApi.blank().then(({ id }) => nav(`/saet/${id}`)).catch((e: Error) => setFailed(e.message));
  return (
    <div className="fm-start">
      <NewTiles onBlank={() => void blank()} onPdf={pick} />
      {failed ? <p className="save-error" role="alert">{failed}</p> : null}
      <div className="fm-head">
        <h3 className="fm-subhead">Seneste</h3>
        <SearchBox value={query} onChange={setQuery} placeholder="Søg i eksamenssæt" />
      </div>
      {error ? <p className="save-error" role="alert">Kunne ikke hente eksamenssæt: {error}</p> : null}
      {sets ? (
        <SetList sets={sets} grouped={false} limit={query ? undefined : 5} query={query}
          onOpen={(id) => nav(`/saet/${id}`)} onChanged={reload} guard={setAsk} />
      ) : null}
      {sets && sets.length > 5 && !query ? (
        <button type="button" className="link-btn fm-all" onClick={onShowAll}>Vis alle {sets.length} eksamenssæt …</button>
      ) : null}
      {ask ? <Confirm ask={ask} onClose={() => setAsk(null)} /> : null}
    </div>
  );
}

// -------------------------------------------------------------------------------------- the File menu

/** The start page ("/"): the File menu's Start as a page of its own, as Word opens. */
export function StartPage() {
  return <FileMenu view="start" page onClose={() => {}} />;
}

export function FileMenu({ view: initialView, current, onClose, page = false }: {
  view: FileView; current?: CurrentSet; onClose: () => void; page?: boolean;
}) {
  const nav = useNavigate();
  const { pick } = useExamOpener();
  const [view, setView] = useState<FileView>(initialView);
  const { sets, error, reload } = useSets();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [query, setQuery] = useState("");
  const [renameFocus, setRenameFocus] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => setView(initialView), [initialView]);
  // a rename in Info shows at once in Start and Åbn
  useEffect(() => { if (current?.title) reload(); }, [current?.title, reload]);
  useEffect(() => { root.current?.querySelector<HTMLElement>("[aria-current=page]")?.focus(); }, []);
  // as a page, Ctrl+O shows Åbn here (as an overlay the exam set or the top bar handles it)
  useEffect(() => {
    if (!page) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "o") { e.preventDefault(); setView("aabn"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page]);

  /** Run `go` (which leaves the open set), asking first to save unsaved work. */
  const leave = useCallback((go: () => void) => {
    if (!current?.dirty) { go(); return; }
    setAsk({
      title: `Gem ændringerne i «${current.title}»?`,
      text: "Du har ændringer, der ikke er gemt. Gemmer du ikke, går de tabt.",
      ok: "Gem", run: () => { current.save().then(go).catch(() => {}); },
      extra: { label: "Gem ikke", run: go },
    });
  }, [current]);

  const openSet = (id: string) => {
    if (id === current?.id) { onClose(); return; }
    leave(() => nav(`/saet/${id}`));
  };
  const blank = () => leave(() => {
    examsetsApi.blank().then(({ id }) => nav(`/saet/${id}`)).catch((e: Error) => setFailed(e.message));
  });
  const pdf = () => leave(pick);

  const items = useMemo(() => {
    const has = !!current;
    return [
      { id: "start", label: "Start", icon: <HomeIcon />, run: () => setView("start") },
      { id: "ny", label: "Ny", icon: <DocIcon />, run: () => setView("ny") },
      { id: "aabn", label: "Åbn", icon: <FolderIcon />, kbd: "Ctrl+O", run: () => setView("aabn") },
      { id: "sep" },
      { id: "info", label: "Info", icon: <InfoIcon />, disabled: !has, run: () => setView("info") },
      { id: "gem", label: "Gem", icon: <SaveIcon />, kbd: "Ctrl+S", disabled: !has || !current?.dirty, dot: !!current?.dirty,
        run: () => { void current?.save(); } },
      { id: "omdoeb", label: "Omdøb", icon: <PenIcon />, disabled: !has, run: () => { setView("info"); setRenameFocus((n) => n + 1); } },
      { id: "luk", label: "Luk", icon: <CloseIcon />, disabled: !has, run: () => leave(() => nav("/")) },
    ] as { id: string; label?: string; icon?: ReactNode; kbd?: string; disabled?: boolean; dot?: boolean; run?: () => void }[];
  }, [current, leave, nav]);

  function onRailKey(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const btns = [...(root.current?.querySelectorAll<HTMLButtonElement>(".fm-rail-item:not(:disabled)") ?? [])];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    btns[(i + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length]?.focus();
    e.preventDefault();
  }

  return (
    <div className={`fm${page ? " fm--page" : ""}`} ref={root} role={page ? undefined : "dialog"} aria-modal={page ? undefined : true}
      aria-label="Fil" onKeyDown={(e) => { if (e.key === "Escape" && !ask && !page) { e.preventDefault(); onClose(); } }}>
      <nav className="fm-rail" aria-label="Fil" onKeyDown={onRailKey}>
        {page ? <div className="fm-rail-top" /> : (
          <button type="button" className="fm-rail-back" onClick={onClose}>
            <BackIcon />Tilbage<kbd>Esc</kbd>
          </button>
        )}
        {items.map((it) => it.id === "sep" ? <div key="sep" className="fm-rail-sep" /> : (
          <button key={it.id} type="button" className="fm-rail-item" disabled={it.disabled}
            aria-current={view === it.id ? "page" : undefined} onClick={it.run}>
            {it.icon}{it.label}{it.dot ? <span className="fm-dot" aria-label="ikke gemt" /> : null}
            {it.kbd ? <kbd>{it.kbd}</kbd> : null}
          </button>
        ))}
        <span className="fm-rail-fill" />
        {!current ? <p className="fm-rail-note">Info, Gem, Omdøb og Luk virker, når et eksamenssæt er åbent.</p> : null}
        <p className="fm-rail-note"><LockIcon />Gemmes kun på denne computer</p>
      </nav>

      <main className="fm-main">
        {failed ? <p className="save-error" role="alert">{failed}</p> : null}
        {error ? <p className="save-error" role="alert">Kunne ikke hente eksamenssæt: {error}</p> : null}
        {view === "start" ? (
          <>
            <h1 className="fm-title">Start</h1>
            <h2 className="fm-subhead">Ny</h2>
            <NewTiles onBlank={blank} onPdf={pdf} />
            <div className="fm-head">
              <h2 className="fm-subhead">Seneste</h2>
              <SearchBox value={query} onChange={setQuery} placeholder="Søg i eksamenssæt" />
            </div>
            {sets ? <SetList sets={sets} currentId={current?.id} grouped={false} limit={query ? undefined : 8} query={query}
              onOpen={openSet} onChanged={(gone) => (gone && gone === current?.id ? nav("/") : reload())} guard={setAsk} /> : null}
          </>
        ) : view === "ny" ? (
          <>
            <h1 className="fm-title">Ny</h1>
            <NewTiles onBlank={blank} onPdf={pdf} />
          </>
        ) : view === "aabn" ? (
          <>
            <h1 className="fm-title">Åbn</h1>
            <div className="fm-head">
              <SearchBox value={query} onChange={setQuery} placeholder="Søg efter navn eller filnavn" />
              <button type="button" className="btn" onClick={pdf}><FolderIcon />Gennemse en PDF …</button>
            </div>
            {sets ? <SetList sets={sets} currentId={current?.id} grouped query={query}
              onOpen={openSet} onChanged={(gone) => (gone && gone === current?.id ? nav("/") : reload())} guard={setAsk} /> : null}
          </>
        ) : current ? (
          <InfoView current={current} renameFocus={renameFocus} guard={setAsk}
            onDeleted={() => nav("/")} />
        ) : null}
      </main>
      {ask ? <Confirm ask={ask} onClose={() => setAsk(null)} /> : null}
    </div>
  );
}

function InfoView({ current, renameFocus, guard, onDeleted }: {
  current: CurrentSet; renameFocus: number; guard: (a: Ask) => void; onDeleted: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (renameFocus) { input.current?.focus(); input.current?.select(); } }, [renameFocus]);
  const rename = (t: string) => {
    if (!t.trim() || t.trim() === current.title) { if (input.current) input.current.value = current.title; return; }
    current.rename(t.trim()).catch((e: Error) => setError(e.message));
  };
  const pct = current.questions ? Math.round((100 * current.answered) / current.questions) : 0;
  return (
    <>
      <h1 className="fm-title">Info</h1>
      <label className="fm-info-name">
        <span className="sr-only">Navn på eksamenssættet</span>
        <input ref={input} key={current.title} defaultValue={current.title}
          onBlur={(e) => rename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") { e.stopPropagation(); (e.target as HTMLInputElement).value = current.title; (e.target as HTMLInputElement).blur(); }
          }} />
      </label>
      <p className="fm-info-file">{current.pages ? current.filename : "Papir · ingen PDF"}</p>
      {error ? <p className="save-error" role="alert">{error}</p> : null}
      <div className="fm-info">
        <div className="fm-cards">
          <div className={`fm-card${current.dirty ? " fm-card--dirty" : ""}`}>
            <button type="button" className="fm-card-btn fm-card-btn--primary" onClick={() => void current.save()}
              disabled={!current.dirty || current.saving}><SaveIcon />Gem</button>
            <span className="fm-card-text">
              <strong>{current.saving ? "Gemmer …" : current.dirty ? "Ikke gemt" : "Alt er gemt"}</strong>
              <span>{current.dirty
                ? "Du har ændringer, der ikke er gemt. Intet gemmes, før du trykker Gem eller Ctrl+S."
                : current.savedAt ? `Sidst gemt ${formatWhen(current.savedAt).toLowerCase()}.` : "Der er intet at gemme endnu."}</span>
            </span>
          </div>
          <div className="fm-card">
            <button type="button" className="fm-card-btn" onClick={() => { input.current?.focus(); input.current?.select(); }}><PenIcon />Omdøb</button>
            <span className="fm-card-text"><strong>Navn</strong><span>Navnet vises i Seneste og i hovedbaren. PDF-filen ændres ikke.</span></span>
          </div>
          <div className="fm-card">
            <button type="button" className="fm-card-btn" onClick={() => guard({
              title: `Nulstil «${current.title}»?`, ok: "Nulstil svar", danger: true,
              text: "Dine svar, facit og kladder slettes, så du kan regne sættet forfra. De udklippede opgaver bliver.",
              run: () => examsetsApi.reset(current.id).then(() => window.location.reload()).catch((e: Error) => setError(e.message)),
            })}><ResetIcon />Nulstil</button>
            <span className="fm-card-text"><strong>Nulstil svar</strong><span>Fjerner dine svar, facit og kladder, så du kan regne sættet igen. De udklippede opgaver bliver.</span></span>
          </div>
          <div className="fm-card">
            <button type="button" className="fm-card-btn fm-card-btn--danger" onClick={() => guard({
              title: `Slet «${current.title}»?`, ok: "Slet", danger: true,
              text: "Sættet og alt dit arbejde slettes fra denne computer. Det kan ikke fortrydes.",
              run: () => examsetsApi.remove(current.id).then(onDeleted).catch((e: Error) => setError(e.message)),
            })}><TrashIcon />Slet</button>
            <span className="fm-card-text"><strong>Slet eksamenssæt</strong><span>Sletter sættet og alt dit arbejde fra denne computer. Kan ikke fortrydes.</span></span>
          </div>
        </div>
        <aside className="fm-props" aria-label="Egenskaber">
          <h2 className="fm-subhead">Egenskaber</h2>
          <dl>
            {current.pages ? <><dt>Sider i PDF</dt><dd>{current.pages}</dd></> : null}
            <dt>Opgaver</dt><dd>{current.questions}</dd>
            <dt>Besvaret</dt><dd>{current.answered} af {current.questions}</dd>
            <dt>Rigtige</dt><dd className={current.checked ? "fm-ok" : ""}>{current.checked ? `${current.right} af ${current.checked} med facit` : "Intet facit endnu"}</dd>
            <dt>Kladder</dt><dd>{current.drafts}</dd>
            <dt>Sidst gemt</dt><dd>{current.savedAt ? formatWhen(current.savedAt) : "Aldrig"}</dd>
          </dl>
          <span className="meter" aria-hidden><span style={{ width: `${pct}%` }} /></span>
          <span className="fm-props-pct">{pct} % besvaret</span>
        </aside>
      </div>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ icons

function Svg({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
  );
}
const BackIcon = () => <Svg><path d="M10 3L5 8l5 5" /></Svg>;
const HomeIcon = () => <Svg><path d="M2.5 7.5L8 3l5.5 4.5V13h-11z" /></Svg>;
const DocIcon = () => <Svg><path d="M4 2h5l3 3v9H4z" /><path d="M9 2v3h3" /></Svg>;
const FolderIcon = () => <Svg><path d="M2 4h4l1.5 1.5H14V13H2z" /></Svg>;
const InfoIcon = () => <Svg><circle cx="8" cy="8" r="5.5" /><path d="M8 7.5V11M8 5.2v.1" /></Svg>;
export const SaveIcon = () => <Svg><path d="M3 3h8l2 2v8H3z" /><path d="M5.5 3v3h4V3M5.5 13V9.5h5V13" /></Svg>;
const PenIcon = () => <Svg><path d="M3 13l1-3.5L10.5 3 13 5.5 6.5 12z" /></Svg>;
const CloseIcon = () => <Svg><path d="M4 4l8 8M12 4l-8 8" /></Svg>;
const ResetIcon = () => <Svg><path d="M3 8a5 5 0 109-3" /><path d="M12 2v3H9" /></Svg>;
const TrashIcon = () => <Svg><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5" /></Svg>;
const PdfPlusIcon = () => <Svg size={34}><path d="M4 2h5l3 3v9H4z" /><path d="M9 2v3h3" /><path d="M6 10.5h4M8 8.5v4" /></Svg>;
