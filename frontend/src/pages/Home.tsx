import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Topic, TopicSummary, topicsApi } from "../api";
import { LockIcon, NewPaperButton, OpenExamButton, RecentSets } from "../components/ExamOpen";
import { Loading } from "../components/Layout";
import { Tex } from "../components/Math";
import { Field, matchAll } from "../fuzzy";
import { useApi } from "../useApi";

/** Two-letter project-style icon, as on the JetBrains welcome screen. */
export function initials(title: string): string {
  const words = title.split(/\s+/).filter((w) => w.length > 2);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

type Entry = {
  key: string;
  kind: "topic" | "formula";
  title: string;
  detail: string;
  latex?: string;
  href: string;
  fields: Field[];
};

async function loadAll(): Promise<{ summaries: TopicSummary[]; topics: Topic[] }> {
  const summaries = await topicsApi.list();
  const topics = await Promise.all(summaries.map((t) => topicsApi.get(t.id)));
  return { summaries, topics };
}

function buildIndex(topics: Topic[]): Entry[] {
  const out: Entry[] = [];
  for (const t of topics) {
    out.push({
      key: t.id,
      kind: "topic",
      title: t.title,
      detail: t.summary,
      href: `/emne/${t.id}`,
      fields: [
        { key: "title", text: t.title, weight: 3 },
        { key: "detail", text: t.summary, weight: 1, exact: true },
      ],
    });
    for (const f of t.formulas) {
      const group = t.groups.find((g) => g.id === f.group)?.title ?? "";
      out.push({
        key: `${t.id}/${f.id}`,
        kind: "formula",
        title: f.name,
        detail: `${t.title}, ${group.toLowerCase()}`,
        latex: f.latex,
        href: `/emne/${t.id}/${f.id}`,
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

export function Home() {
  const [data, error] = useApi(loadAll, []);
  const index = useMemo(() => (data ? buildIndex(data.topics) : []), [data]);

  return (
    <main className="welcome">
      <section className="welcome-panel">
        <h1 className="welcome-title">Physix</h1>
        <p className="welcome-lead">Find en formel eller vælg et emne.</p>
        <SearchEverywhere index={index} />
        <div className="welcome-section-row">
          <h2 className="welcome-section">Eksamen</h2>
          <NewPaperButton />
          <OpenExamButton />
        </div>
        <p className="welcome-hint">
          Papir: lav en side pr. spørgsmål og skriv det selv. PDF: åbn eller træk den ind, og klip opgaverne ud.{" "}
          <LockIcon />Gemmes kun på denne computer.
        </p>
        <RecentSets />
        <h2 className="welcome-section">Emner</h2>
        {!data ? (
          <Loading error={error} />
        ) : (
          <ul className="project-list">
            {data.summaries.map((t) => (
              <TopicRow key={t.id} topic={t} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

/** Fuzzy search over topics and formulas. Shift twice focuses it, as in the IDE. */
function SearchEverywhere({ index }: { index: Entry[] }) {
  const nav = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    if (!q.trim()) return [];
    const scored = index
      .map((e) => ({ e, m: matchAll(q, e.fields) }))
      .filter((r): r is { e: Entry; m: NonNullable<typeof r.m> } => r.m !== null)
      .sort((a, b) => b.m.score - a.m.score);
    const best = scored[0]?.m.score ?? 0;
    return scored.filter((r) => r.m.score >= best * 0.35).slice(0, 12);
  }, [q, index]);

  useEffect(() => setActive(0), [q]);

  // double Shift focuses the search field
  useEffect(() => {
    let last = 0;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Shift" || e.repeat) return;
      const now = Date.now();
      if (now - last < 350) inputRef.current?.focus();
      last = now;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown") setActive((i) => Math.min(i + 1, results.length - 1));
    else if (e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
    else if (e.key === "Enter" && results[active]) nav(results[active].e.href);
    else if (e.key === "Escape") setQ("");
    else return;
    e.preventDefault();
  }

  return (
    <div className="search">
      <div className="search-field">
        <svg className="search-icon" viewBox="0 0 16 16" aria-hidden>
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
          placeholder="Søg i formler og emner, fx kalorimetri, stråling eller mcΔT"
          aria-label="Søg i formler og emner"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="search-results"
          aria-activedescendant={results[active] ? `sr-${active}` : undefined}
          autoFocus
        />
        <kbd className="search-kbd" aria-hidden>⇧⇧</kbd>
      </div>

      {q.trim() ? (
        results.length ? (
          <ul className="search-results" id="search-results" role="listbox">
            {results.map(({ e, m }, i) => (
              <li
                key={e.key}
                id={`sr-${i}`}
                role="option"
                aria-selected={i === active}
                className={`search-row${i === active ? " search-row--active" : ""}`}
                onMouseMove={(e) => { if (e.movementX || e.movementY) setActive(i); }}
                onMouseDown={(ev) => {
                  ev.preventDefault();
                  nav(e.href);
                }}
              >
                {e.kind === "formula" ? (
                  <span className="node-icon" aria-hidden>f</span>
                ) : (
                  <span className="project-icon project-icon--xs" aria-hidden>{initials(e.title)}</span>
                )}
                <span className="search-text">
                  <span className="search-title">{highlight(e.title, m.hits.title)}</span>
                  <span className="search-detail">{e.detail}</span>
                </span>
                {e.latex ? <span className="search-tex"><Tex tex={e.latex} /></span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="search-empty">Ingen formler eller emner matcher «{q.trim()}». Prøv et kortere ord eller et symbol som Q eller ΔL.</p>
        )
      ) : null}
    </div>
  );
}

function highlight(text: string, indices?: number[]): ReactNode {
  if (!indices?.length) return text;
  const set = new Set(indices);
  return [...text].map((ch, i) => (set.has(i) ? <mark key={i}>{ch}</mark> : ch));
}

function TopicRow({ topic }: { topic: TopicSummary }) {
  return (
    <li>
      <Link to={`/emne/${topic.id}`} className="project-row">
        <span className="project-icon" aria-hidden>{initials(topic.title)}</span>
        <span className="project-text">
          <span className="project-name">{topic.title}</span>
          <span className="project-summary">{topic.summary}</span>
        </span>
        <span className="project-count">
          <strong>{topic.n_formulas}</strong> formler
        </span>
      </Link>
    </li>
  );
}
