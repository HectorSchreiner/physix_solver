import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Topic, TopicSummary, topicsApi } from "../api";
import { Field, matchAll } from "../fuzzy";
import { useApi } from "../useApi";
import { Tex } from "./Math";

/*
 * "Emner ▾" in the top bar: the way to a topic page, and the search over topics and formulas that used to
 * be on the home page. Empty: the topics. Typing: fuzzy results, best first. ↑/↓, Enter, Esc; ⇧⇧ opens it.
 */

/** Two-letter project-style icon, as on the JetBrains welcome screen. */
export function initials(title: string): string {
  const words = title.split(/\s+/).filter((w) => w.length > 2);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

type Entry = { key: string; kind: "topic" | "formula"; title: string; detail: string; latex?: string; href: string; fields: Field[] };

async function loadAll(): Promise<{ summaries: TopicSummary[]; topics: Topic[] }> {
  const summaries = await topicsApi.list();
  const topics = await Promise.all(summaries.map((t) => topicsApi.get(t.id)));
  return { summaries, topics };
}

function buildIndex(topics: Topic[]): Entry[] {
  const out: Entry[] = [];
  for (const t of topics) {
    out.push({
      key: t.id, kind: "topic", title: t.title, detail: t.summary, href: `/emne/${t.id}`,
      fields: [{ key: "title", text: t.title, weight: 3 }, { key: "detail", text: t.summary, weight: 1, exact: true }],
    });
    for (const f of t.formulas) {
      const group = t.groups.find((g) => g.id === f.group)?.title ?? "";
      out.push({
        key: `${t.id}/${f.id}`, kind: "formula", title: f.name, detail: `${t.title}, ${group.toLowerCase()}`,
        latex: f.latex, href: `/emne/${t.id}/${f.id}`,
        fields: [
          { key: "title", text: f.name, weight: 3 },
          { key: "group", text: group, weight: 1.5 },
          { key: "symbols", text: f.symbols.map((s) => s.name).join(", "), weight: 1.2 },
          { key: "latex", text: f.latex.replace(/\\[a-zA-Z]+/g, " "), weight: 1 },
          { key: "detail", text: [f.summary, ...(f.use_when ?? [])].join(" "), weight: 0.6, exact: true },
        ],
      });
    }
  }
  return out;
}

function highlight(text: string, indices?: number[]): ReactNode {
  if (!indices?.length) return text;
  const set = new Set(indices);
  return [...text].map((ch, i) => (set.has(i) ? <mark key={i}>{ch}</mark> : ch));
}

/**
 * `guard(go)` runs before leaving the page (the exam set asks to save first); `openSignal` opens the menu
 * with the search focused whenever it changes (⇧⇧).
 */
export function TopicMenu({ guard, openSignal = 0 }: { guard?: (go: () => void) => void; openSignal?: number }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [data] = useApi(loadAll, []);
  const index = useMemo(() => (data ? buildIndex(data.topics) : []), [data]);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // on Værktøjer the menu switches between the topics' tools; elsewhere it goes to the topic's formulas
  const tools = pathname.startsWith("/vaerktoejer");
  const base = tools ? "/vaerktoejer" : "/emne";
  const current = data?.summaries.find((t) => pathname === `${base}/${t.id}` || pathname.startsWith(`${base}/${t.id}/`));

  type Row = { key: string; href: string; node: ReactNode; label: string };
  const rows: Row[] = useMemo(() => {
    if (!data) return [];
    if (!q.trim()) {
      return data.summaries.map((t) => ({
        key: t.id, href: `${base}/${t.id}`, label: t.title,
        node: (
          <>
            <span className="project-icon project-icon--xs" aria-hidden>{initials(t.title)}</span>
            <span className="search-text"><span className="search-title">{t.title}</span><span className="search-detail">{t.summary}</span></span>
            {tools ? null : <span className="topic-menu-count">{t.n_formulas} formler</span>}
          </>
        ),
      }));
    }
    const scored = index
      .map((e) => ({ e, m: matchAll(q, e.fields) }))
      .filter((r): r is { e: Entry; m: NonNullable<typeof r.m> } => r.m !== null)
      .sort((a, b) => b.m.score - a.m.score);
    const best = scored[0]?.m.score ?? 0;
    return scored.filter((r) => r.m.score >= best * 0.35).slice(0, 12).map(({ e, m }) => ({
      key: e.key, href: e.href, label: e.title,
      node: (
        <>
          {e.kind === "formula" ? <span className="node-icon" aria-hidden>f</span>
            : <span className="project-icon project-icon--xs" aria-hidden>{initials(e.title)}</span>}
          <span className="search-text"><span className="search-title">{highlight(e.title, m.hits.title)}</span><span className="search-detail">{e.detail}</span></span>
          {e.latex ? <span className="search-tex"><Tex tex={e.latex} /></span> : null}
        </>
      ),
    }));
  }, [data, index, q, base, tools]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => { setOpen(false); setQ(""); }, [pathname]);
  useEffect(() => { if (openSignal) { setOpen(true); setTimeout(() => input.current?.focus(), 0); } }, [openSignal]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) { setOpen(false); setQ(""); } };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  const go = (href: string) => {
    const leave = () => { setOpen(false); setQ(""); nav(href); };
    if (guard) guard(leave); else leave();
  };

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown") setActive((i) => Math.min(i + 1, rows.length - 1));
    else if (e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
    else if (e.key === "Enter" && rows[active]) go(rows[active].href);
    else if (e.key === "Escape") { if (q) setQ(""); else setOpen(false); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <div className="tb-pop topic-menu" ref={root}>
      <button type="button" className={`tb-btn${open ? " is-on" : ""}`} aria-haspopup="listbox" aria-expanded={open}
        title="Gå til et emne eller søg i formler (⇧⇧)"
        onClick={() => { setOpen(!open); setTimeout(() => input.current?.focus(), 0); }}>
        {current ? <><span className="topic-menu-kicker">Emne</span>{current.title}</> : "Emner"}
        <svg className="icon" viewBox="0 0 16 16" aria-hidden><path d="M4.5 6.5L8 10l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open ? (
        <div className="topic-menu-pop" onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation(); }}>
          <div className="search-field">
            <svg className="search-icon" viewBox="0 0 16 16" aria-hidden>
              <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
              placeholder="Søg i formler og emner, fx kalorimetri eller mcΔT" aria-label="Søg i formler og emner"
              role="combobox" aria-expanded aria-controls="topic-menu-list"
              aria-activedescendant={rows[active] ? `tm-${active}` : undefined} />
          </div>
          {q.trim() && !rows.length ? (
            <p className="search-empty">Ingen formler eller emner matcher «{q.trim()}». Prøv et kortere ord eller et symbol som Q eller ΔL.</p>
          ) : (
            <ul className="topic-menu-list" id="topic-menu-list" role="listbox" aria-label={q.trim() ? "Resultater" : "Emner"}>
              {!q.trim() ? <li className="topic-menu-head" role="presentation">Emner</li> : null}
              {rows.map((r, i) => (
                <li key={r.key} id={`tm-${i}`} role="option" aria-selected={i === active}
                  className={`search-row topic-menu-row${i === active ? " search-row--active" : ""}`}
                  onMouseMove={(e) => { if (e.movementX || e.movementY) setActive(i); }}
                  onMouseDown={(e) => { e.preventDefault(); go(r.href); }}>
                  {r.node}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
