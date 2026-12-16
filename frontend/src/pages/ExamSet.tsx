import { KeyboardEvent, MouseEvent as ReactMouseEvent, MutableRefObject, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Block, Box, Draft, ExamQuestion, ExamSet, ExamWork, Topic, examsetsApi, topicsApi } from "../api";
import { FolderIcon, LockIcon, OpenExamButton, setInitials, useExamOpener } from "../components/ExamOpen";
import { Ask, Confirm, FileMenu, FileView } from "../components/FileMenu";
import { TopicMenu } from "../components/TopicMenu";
import { Loading, MainToolbar } from "../components/Layout";
import {
  MoreIcon, PageApi, PageEditor, hasTools, newId, normalize, pageText, plainText, solverBlock, textBlock,
} from "../components/PageEditor";
import { FreeState, InsertTarget, Tool, ToolStrip, ToolWindow, initialFree } from "../components/ToolWindows";
import { useApi } from "../useApi";
import { ExerciseIcon, FormulaFocus } from "./Topic";

/* Tab keys: "pdf", "q:4" (question 4), "d:<id>" (draft), "f:<topic>/<formula>" (formula). */
type Key = string;
const LETTERS = "ABCDEFGHIJ".split("");

type Work = Omit<ExamWork, "saved_at">;
type SnipTarget = { n: number } | null; // null = cut out a new question; {n} = cut out again for question n

/** /saet/:id – the set, or an error from opening a file. */
export function ExamSetPage() {
  const { id = "" } = useParams();
  const loc = useLocation();
  if (id === "fejl") {
    const st = (loc.state ?? {}) as { error?: string; filename?: string };
    return <ExamError message={st.error ?? "Filen kunne ikke åbnes."} filename={st.filename} />;
  }
  return <ExamSetLoader key={id} id={id} />;
}

function ExamSetLoader({ id }: { id: string }) {
  const [set, error] = useApi(() => examsetsApi.get(id), [id]);
  if (!set) return <Loading error={error} />;
  return <ExamWorkspace set={set} />;
}

function ExamError({ message, filename }: { message: string; filename?: string }) {
  const nav = useNavigate();
  const { pick } = useExamOpener();
  return (
    <div className="workspace">
      <aside className="toolwindow" aria-label="Eksamenssæt">
        <div className="toolwindow-header"><span className="toolwindow-title">Eksamenssæt</span></div>
        <div className="tw-empty">
          <p className="tw-empty-title">Intet eksamenssæt åbent</p>
          <p>Åbn et eksamenssæt i PDF, klip opgaverne ud, og løs dem med formlerne og solveren ved siden af.</p>
          <OpenExamButton />
          <p className="muted">Eller træk en PDF ind i vinduet.</p>
        </div>
        <LocalFooter />
      </aside>
      <main className="editor">
        <div className="tabs" role="tablist" aria-label="Åbne faner" />
        <div className="center-card-wrap">
          <div className="center-card" role="alertdialog" aria-labelledby="exam-err">
            <div className="center-card-error">
              <ErrorIcon />
              <div><p className="center-card-title" id="exam-err">{message}</p></div>
            </div>
            {filename ? <div className="center-card-detail"><span className="center-card-file">{filename}</span></div> : null}
            <div className="center-card-actions">
              <span className="spacer" />
              <button type="button" className="btn" onClick={() => nav("/")}>Annullér</button>
              <button type="button" className="btn btn--primary" autoFocus onClick={pick}><FolderIcon />Vælg en anden fil</button>
            </div>
          </div>
        </div>
      </main>
      <footer className="statusbar">
        <span className="crumbs"><Link to="/">Forside</Link><span aria-hidden>›</span><span>Eksamenssæt</span></span>
        <span className="statusbar-hint">Enter vælger en anden fil</span>
      </footer>
    </div>
  );
}
// ------------------------------------------------------------------------------- the workspace

async function loadTopics(): Promise<{ topics: Topic[] }> {
  const list = await topicsApi.list();
  return { topics: await Promise.all(list.map((t) => topicsApi.get(t.id))) };
}

/**
 * The saved work, with pages built from the older per-question fields (texts, notes, solver, draft text)
 * the first time a set is opened in this version. `migrated` says whether anything moved.
 */
function workOf(w: ExamWork, hasPdf: boolean): { work: Work; migrated: boolean } {
  const pages: Record<string, Block[]> = { ...(w.pages ?? {}) };
  let migrated = false;
  const nums = new Set([...Object.keys(w.texts ?? {}), ...Object.keys(w.notes ?? {}), ...Object.keys(w.solver ?? {})]);
  for (const n of nums) {
    const key = `q:${n}`;
    if (pages[key]) continue;
    const parts: Block[] = [];
    const text = [w.texts?.[n], w.notes?.[n]].filter((x) => x?.trim()).join("\n\n");
    if (text) parts.push(textBlock(text));
    const s = w.solver?.[n];
    if (s && (s.attached || s.rows?.length)) parts.push(solverBlock({ rows: s.rows ?? [], target: s.target ?? "" }));
    pages[key] = normalize(parts);
    migrated = true;
  }
  const drafts = (w.drafts ?? []).map((d) => {
    if (!d.text || pages[`d:${d.id}`]) return d;
    pages[`d:${d.id}`] = normalize([textBlock(d.text)]);
    migrated = true;
    return { ...d, text: "" };
  });
  const tabs = (w.tabs?.length ? w.tabs : hasPdf ? ["pdf"] : []).filter((t) => hasPdf || t !== "pdf");
  const active = w.active && tabs.includes(w.active) ? w.active : tabs[0] ?? (hasPdf ? "pdf" : null);
  return {
    migrated,
    work: {
      answers: w.answers ?? {}, keys: w.keys ?? {}, topics: w.topics ?? {},
      notes: migrated ? {} : w.notes ?? {}, texts: migrated ? {} : w.texts ?? {}, solver: migrated ? {} : w.solver ?? {},
      pages, drafts, opened: w.opened ?? [],
      tabs,
      active,
    },
  };
}

/** The work without what only says where the student is (tabs, active page, opened marks). */
function contentOf(w: Work): string {
  return JSON.stringify({ ...w, tabs: undefined, active: undefined, opened: undefined });
}

function usePref<T extends string>(key: string, initial: T | null): [T | null, (v: T | null) => void] {
  const [v, setV] = useState<T | null>(() => {
    try {
      const s = localStorage.getItem(key);
      return s === null ? initial : s === "" ? null : (s as T);
    } catch {
      return initial;
    }
  });
  const set = useCallback((x: T | null) => {
    setV(x);
    try {
      localStorage.setItem(key, x ?? "");
    } catch {
      /* storage unavailable: the choice holds for this visit */
    }
  }, [key]);
  return [v, set];
}

function ExamWorkspace({ set: initialSet }: { set: ExamSet }) {
  const setId = initialSet.id;
  const hasPdf = initialSet.pages > 0;
  const [title, setTitle] = useState(initialSet.title);
  const [questions, setQuestions] = useState<ExamQuestion[]>(initialSet.questions);
  const [initial] = useState(() => workOf(initialSet.work, hasPdf));
  const [work, setWork] = useState<Work>(initial.work);
  const [savedJson, setSavedJson] = useState(() => (initial.migrated ? "" : JSON.stringify(initial.work)));
  const [saveState, setSaveState] = useState<{ kind: "idle" | "saving" | "saved" | "error"; at?: number; msg?: string }>(
    initialSet.work.saved_at ? { kind: "saved", at: initialSet.work.saved_at } : { kind: "idle" },
  );
  const [snip, setSnip] = useState<{ on: boolean; target: SnipTarget }>({ on: false, target: null });
  const [pdfJump, setPdfJump] = useState<{ page: number; t: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sel, setSel] = useState<Key>(() => work.active ?? (hasPdf ? "pdf" : `q:${initialSet.questions[0]?.n ?? 1}`));
  const [formulas] = useApi(loadTopics, []);
  const [navOpen, setNavOpen] = usePref<"open">("physix.nav", "open");
  const [tool, setTool] = usePref<Tool>("physix.tool", "formulas");
  const lastTool = useRef<Tool>(tool ?? "formulas");
  const [free, setFree] = useState<FreeState>(initialFree);
  const [searchFocus, setSearchFocus] = useState(0);
  const pageApi = useRef<PageApi | null>(null);
  const byN = useMemo(() => new Map(questions.map((q) => [q.n, q])), [questions]);

  const { tabs, active } = work;
  const patch = useCallback((p: Partial<Work>) => setWork((w) => ({ ...w, ...p })), []);
  // open tabs, the active page and "opened" marks are saved with the work, but changing them is not an unsaved change
  const savedContent = useMemo(() => (savedJson ? contentOf(JSON.parse(savedJson) as Work) : ""), [savedJson]);
  const dirty = contentOf(work) !== savedContent;
  const openTool = (t: Tool | null) => {
    if (t) lastTool.current = t;
    setTool(t);
  };
  const toggleTool = (t: Tool) => openTool(tool === t ? null : t);
  const toggleTools = () => openTool(tool ? null : lastTool.current);
  const openSearch = () => {
    openTool("search");
    setSearchFocus((n) => n + 1);
  };

  // ---- saving: only when the user asks (the "Gem" button or Ctrl+S)
  const saving = useRef(false);
  const save = useCallback((): Promise<void> => {
    if (saving.current || !dirty) return Promise.resolve();
    saving.current = true;
    const snapshot = work;
    setSaveState({ kind: "saving" });
    return examsetsApi
      .save(setId, snapshot)
      .then((w) => {
        setSavedJson(JSON.stringify(snapshot));
        setSaveState({ kind: "saved", at: w.saved_at ?? Date.now() / 1000 });
      })
      .catch((e: Error) => {
        setSaveState({ kind: "error", msg: e.message });
        throw e;
      })
      .finally(() => {
        saving.current = false;
      });
  }, [setId, work, dirty]);
  const [fileMenu, setFileMenu] = useState<FileView | null>(null);
  const [leaveAsk, setLeaveAsk] = useState<Ask | null>(null);
  /** Run `go` (which leaves this set), asking first to save unsaved work. */
  const guardLeave = (go: () => void) => {
    if (!dirty) { go(); return; }
    setLeaveAsk({
      title: `Gem ændringerne i «${title}»?`, text: "Du har ændringer, der ikke er gemt. Gemmer du ikke, går de tabt.",
      ok: "Gem", run: () => { save().then(go).catch(() => {}); }, extra: { label: "Gem ikke", run: go },
    });
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const isDirtyTab = (k: Key): boolean => {
    if (!dirty || !savedJson) return dirty;
    const saved = JSON.parse(savedJson) as Work;
    const page = (x: Work) => JSON.stringify(x.pages[k] ?? null);
    if (k.startsWith("q:")) {
      const n = k.slice(2);
      return page(work) !== page(saved) || (["answers", "keys", "topics"] as const).some(
        (f) => JSON.stringify(work[f][n] ?? null) !== JSON.stringify(saved[f][n] ?? null),
      );
    }
    if (k.startsWith("d:")) {
      const id = k.slice(2);
      return page(work) !== page(saved)
        || JSON.stringify(work.drafts.find((d) => d.id === id) ?? null) !== JSON.stringify(saved.drafts.find((d) => d.id === id) ?? null);
    }
    return false;
  };

  // ---- tabs
  // A formula opens in one temporary "preview" tab (italic) that the next formula replaces. It is not saved;
  // double-click it or drag it to keep it as a normal tab.
  const [preview, setPreview] = useState<Key | null>(null);
  const openTab = useCallback(
    (k: Key) => {
      const asPreview = k.startsWith("f:");
      setWork((w) => {
        const n = k.startsWith("q:") ? Number(k.slice(2)) : null;
        if (asPreview && !w.tabs.includes(k)) setPreview(k);
        return {
          ...w,
          tabs: w.tabs.includes(k) || asPreview ? w.tabs : [...w.tabs, k],
          active: k,
          opened: n !== null && !w.opened.includes(n) ? [...w.opened, n] : w.opened,
        };
      });
      if (k.startsWith("q:") || k.startsWith("d:") || k === "pdf") setSel(k);
    },
    [],
  );
  const closeTab = useCallback((k: Key) => {
    setPreview((p) => (p === k ? null : p));
    setWork((w) => {
      if (!w.tabs.includes(k)) return { ...w, active: w.active === k ? w.tabs[w.tabs.length - 1] ?? null : w.active };
      const i = w.tabs.indexOf(k);
      const next = w.tabs.filter((x) => x !== k);
      return { ...w, tabs: next, active: k === w.active ? next[Math.min(i, next.length - 1)] ?? null : w.active };
    });
  }, []);
  /** Keep a tab (the preview becomes a normal tab) and put it before `before` (or last). */
  const moveTab = useCallback((k: Key, before: Key | null) => {
    setPreview((p) => (p === k ? null : p));
    setWork((w) => {
      const rest = w.tabs.filter((x) => x !== k);
      const i = before ? rest.indexOf(before) : -1;
      return { ...w, tabs: i < 0 ? [...rest, k] : [...rest.slice(0, i), k, ...rest.slice(i)] };
    });
  }, []);
  const shownTabs = preview && !tabs.includes(preview) ? [...tabs, preview] : tabs;
  const cycleTab = (delta: number) => {
    if (!tabs.length) return;
    const i = active ? tabs.indexOf(active) : -1;
    openTab(tabs[(i + delta + tabs.length) % tabs.length]);
  };
  const goQuestion = (delta: number) => {
    if (!questions.length) return;
    const from = active?.startsWith("q:") ? active : sel;
    const i = questions.findIndex((q) => `q:${q.n}` === from);
    const q = i < 0 ? questions[0] : questions[i + delta];
    if (q) openTab(`q:${q.n}`);
  };

  // ---- pages
  const pageOf = (k: Key): Block[] => work.pages[k] ?? [];
  const setPage = useCallback((k: Key, blocks: Block[]) => setWork((w) => ({ ...w, pages: { ...w.pages, [k]: blocks } })), []);

  // ---- questions
  const nextN = () => Math.max(0, ...questions.map((q) => q.n)) + 1;
  const addQuestion = async (q: { n?: number; title?: string; page?: number; box?: Box }) => {
    const made = await examsetsApi.addQuestion(setId, q);
    setQuestions((qs) => [...qs, made].sort((a, b) => a.n - b.n));
    openTab(`q:${made.n}`);
    return made;
  };
  const newQuestion = () => addQuestion({}).catch((e: Error) => setNotice(e.message));
  const recut = async (n: number, page: number, box: Box) => {
    const q = await examsetsApi.updateQuestion(setId, n, { page, box });
    setQuestions((qs) => qs.map((x) => (x.n === n ? q : x)));
    openTab(`q:${n}`);
  };
  const editQuestion = async (n: number, change: { n?: number; title?: string }) => {
    const q = await examsetsApi.updateQuestion(setId, n, change);
    setQuestions((qs) => qs.map((x) => (x.n === n ? q : x)).sort((a, b) => a.n - b.n));
    if (change.n && change.n !== n) {
      // the server moved the saved work; move the unsaved copy too
      const to = change.n;
      const move = <T,>(r: Record<string, T>, from: string, dest: string) => {
        const out = { ...r };
        if (from in out) { out[dest] = out[from]; delete out[from]; }
        return out;
      };
      setWork((w) => ({
        ...w, answers: move(w.answers, String(n), String(to)), keys: move(w.keys, String(n), String(to)),
        topics: move(w.topics, String(n), String(to)), pages: move(w.pages, `q:${n}`, `q:${to}`),
        drafts: w.drafts.map((d) => (d.question === n ? { ...d, question: to } : d)),
        tabs: w.tabs.map((t) => (t === `q:${n}` ? `q:${to}` : t)),
        active: w.active === `q:${n}` ? `q:${to}` : w.active,
        opened: w.opened.map((x) => (x === n ? to : x)),
      }));
      setSel(`q:${to}`);
    }
  };
  const deleteQuestion = async (n: number) => {
    await examsetsApi.deleteQuestion(setId, n);
    setQuestions((qs) => qs.filter((x) => x.n !== n));
    const drop = <T,>(r: Record<string, T>, k: string) => { const out = { ...r }; delete out[k]; return out; };
    setWork((w) => {
      const tabsLeft = w.tabs.filter((t) => t !== `q:${n}`);
      return {
        ...w, answers: drop(w.answers, String(n)), keys: drop(w.keys, String(n)), topics: drop(w.topics, String(n)),
        pages: drop(w.pages, `q:${n}`),
        drafts: w.drafts.map((d) => (d.question === n ? { ...d, question: null } : d)),
        tabs: tabsLeft, active: w.active === `q:${n}` ? tabsLeft[0] ?? null : w.active, opened: w.opened.filter((x) => x !== n),
      };
    });
    setNotice(`Opgave ${n} er slettet.`);
  };

  // ---- drafts
  const newDraft = (question: number | null = null) => {
    const used = work.drafts.map((d) => Number(d.title.match(/^Kladde (\d+)$/)?.[1] ?? 0));
    const d: Draft = { id: newId("k"), title: `Kladde ${Math.max(0, ...used) + 1}`, text: "", question };
    setWork((w) => ({ ...w, drafts: [...w.drafts, d] }));
    openTab(`d:${d.id}`);
  };
  const deleteDraft = (id: string) => {
    closeTab(`d:${id}`);
    setWork((w) => {
      const pages = { ...w.pages };
      delete pages[`d:${id}`];
      return { ...w, drafts: w.drafts.filter((y) => y.id !== id), pages };
    });
  };


  // ---- labels
  const findFormula = (k: Key) => {
    const [tid, fid] = k.slice(2).split("/");
    const t = formulas?.topics.find((x) => x.id === tid);
    return t ? { topic: t, formula: t.formulas.find((f) => f.id === fid) } : null;
  };
  const label = (k: Key): string => {
    if (k === "pdf") return title.endsWith(".pdf") ? title : `${title}.pdf`;
    if (k.startsWith("q:")) return `Opgave ${k.slice(2)}`;
    if (k.startsWith("d:")) return work.drafts.find((d) => d.id === k.slice(2))?.title || "Kladde";
    return findFormula(k)?.formula?.name ?? "Formel";
  };

  const answered = questions.filter((q) => work.answers[String(q.n)]).length;
  const checked = questions.filter((q) => work.answers[String(q.n)] && work.keys[String(q.n)]);
  const right = checked.filter((q) => work.answers[String(q.n)] === work.keys[String(q.n)]).length;
  const activeQ = active?.startsWith("q:") ? byN.get(Number(active.slice(2))) : undefined;
  const activeDraft = active?.startsWith("d:") ? work.drafts.find((d) => d.id === active.slice(2)) : undefined;
  const activeFormula = active?.startsWith("f:") ? findFormula(active) : null;
  const allTopics = formulas?.topics ?? [];
  const topicsOf = (n: number) => (work.topics[String(n)] ?? []).flatMap((id) => allTopics.filter((t) => t.id === id));
  const pageTopics = activeQ ? topicsOf(activeQ.n) : activeDraft?.question ? topicsOf(activeDraft.question) : [];
  const pageKey = activeQ ? `q:${activeQ.n}` : activeDraft ? `d:${activeDraft.id}` : null;
  const target: InsertTarget = pageKey ? {
    label: label(pageKey),
    insertText: (md) => pageApi.current?.insertText(md),
    insertBlock: (b) => pageApi.current?.insertBlock(b),
  } : null;
  const solverPages = [
    ...questions.filter((q) => pageOf(`q:${q.n}`).some((b) => b.kind === "solver")).map((q) => ({ key: `q:${q.n}`, label: `Opgave ${q.n}` })),
    ...work.drafts.filter((d) => pageOf(`d:${d.id}`).some((b) => b.kind === "solver")).map((d) => ({ key: `d:${d.id}`, label: d.title || "Kladde" })),
  ].map((p) => {
    const s = pageOf(p.key).find((b) => b.kind === "solver") as Extract<Block, { kind: "solver" }>;
    const r = s.session.results?.find((x) => x.q === s.session.target) ?? s.session.results?.[0];
    return { ...p, summary: r ? `${r.sym.replace(/[\\{}]/g, "")} = ${r.display}` : `${s.session.rows.length} ${s.session.rows.length === 1 ? "størrelse" : "størrelser"}` };
  });
  const openInPanel = (b: Block) => {
    if (b.kind === "solver") {
      setFree((f) => ({ ...f, solver: { key: f.solver.key + 1, session: JSON.parse(JSON.stringify(b.session)) } }));
      openTool("solver");
    } else if (b.kind === "convert") {
      setFree((f) => ({ ...f, conv: { ...b.conv } }));
      openTool("convert");
    }
  };

  // ---- keyboard
  useEffect(() => {
    let lastShift = 0;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (fileMenu) {
        // the File menu covers the workspace: only Ctrl+S and Ctrl+O reach it
        if (mod && !e.altKey && e.key.toLowerCase() === "s") { e.preventDefault(); save().catch(() => {}); }
        else if (mod && !e.altKey && e.key.toLowerCase() === "o") { e.preventDefault(); setFileMenu("aabn"); }
        return;
      }
      if (e.altKey && !mod && e.code === "KeyF") {
        e.preventDefault();
        setFileMenu("info");
        return;
      }
      const typing = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]");
      if (e.key === "Shift" && !e.repeat) {
        const now = Date.now();
        if (now - lastShift < 350) openSearch();
        lastShift = now;
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save().catch(() => {});
      } else if (mod && !e.altKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        setFileMenu("aabn");
      } else if (e.altKey && !mod && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        goQuestion(e.key === "ArrowLeft" ? -1 : 1);
      } else if (e.altKey && !mod && (e.key === "PageUp" || e.key === "PageDown")) {
        e.preventDefault();
        cycleTab(e.key === "PageUp" ? -1 : 1);
      } else if (e.ctrlKey && e.key === "Tab") {
        e.preventDefault();
        cycleTab(e.shiftKey ? -1 : 1);
      } else if (e.altKey && !mod && e.code === "Digit1") {
        e.preventDefault();
        setNavOpen(navOpen ? null : "open");
      } else if (e.altKey && !mod && e.code === "Digit2") {
        e.preventDefault();
        toggleTools();
      } else if (e.altKey && !mod && e.code === "KeyN") {
        e.preventDefault();
        if (e.shiftKey) newDraft(active?.startsWith("q:") ? Number(active.slice(2)) : null);
        else void newQuestion();
      } else if (e.altKey && !mod && e.code === "KeyW" && active) {
        e.preventDefault();
        closeTab(active);
      } else if (hasPdf && !typing && !mod && !e.altKey && e.key.toLowerCase() === "k" && active === "pdf") {
        e.preventDefault();
        setSnip((s) => ({ on: !s.on, target: null }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const pageProps = {
    setId, allTopics, formulas: !!formulas, apiRef: pageApi,
    onFormula: () => openTool("formulas"), onOpenInPanel: openInPanel,
  };

  return (
    <div className="examws">
      <MainToolbar>
        <button type="button" className="tb-btn tb-file" aria-haspopup="dialog" onClick={() => setFileMenu("info")}
          title="Fil: ny, åbn, gem, omdøb, luk (Alt+F)">Fil</button>
        <span className="tb-sep" aria-hidden />
        <span className="tb-title tb-set"><span className="project-icon project-icon--xs project-icon--set" aria-hidden>{setInitials(title)}</span><strong>{title}</strong></span>
        <span className="tb-sep" aria-hidden />
        <TopicMenu guard={guardLeave} />
        <span className="tb-sep" aria-hidden />
        <button type="button" className="tb-btn" onClick={() => void newQuestion()}><PlusIcon />Ny side<kbd>Alt+N</kbd></button>
        <span className="toolbar-spacer" />
        <SaveStatus state={saveState} dirty={dirty} onRetry={() => { setSaveState({ kind: "idle" }); save().catch(() => {}); }} />
        <button type="button" className="tb-btn" onClick={() => { save().catch(() => {}); }} disabled={!dirty || saveState.kind === "saving"}
          title="Gem dit arbejde (Ctrl+S)"><SaveIcon />Gem<kbd>Ctrl+S</kbd></button>
        <span className="tb-sep" aria-hidden />
        <button type="button" className="tb-btn" onClick={openSearch}><SearchIcon />Søg overalt<kbd>⇧⇧</kbd></button>
        <button type="button" className={`tb-btn tb-icon${tool ? " is-on" : ""}`} aria-pressed={!!tool} onClick={toggleTools}
          aria-label="Vis/skjul værktøjer (Alt+2)" title="Vis/skjul værktøjer (Alt+2)"><PanelIcon side="right" /></button>
      </MainToolbar>

      <div className="examws-row">
        {navOpen ? (
          <nav className="navpanel" aria-label="Navigation">
            <div className="navpanel-head">
              <span className="navpanel-label">Eksamenssæt</span>
              <button type="button" className="icon-btn" aria-label="Skjul navigation (Alt+1)" title="Skjul navigation (Alt+1)"
                onClick={() => setNavOpen(null)}><PanelIcon side="left" /></button>
            </div>
            <Progress answered={answered} total={questions.length} checked={checked.length} right={right} />
            <SetTree questions={questions} work={work} sel={sel} setSel={setSel} onOpen={openTab} hasPdf={hasPdf}
              pdfLabel={label("pdf")} pdfPages={initialSet.pages} isDirty={isDirtyTab}
              onNewQuestion={() => void newQuestion()}
              onSnip={() => { openTab("pdf"); setSnip({ on: true, target: null }); }}
              onNewDraft={(q) => newDraft(q)}
              onRecut={(n) => {
                const q = byN.get(n);
                openTab("pdf");
                if (q?.page) setPdfJump({ page: q.page, t: Date.now() });
                setSnip({ on: true, target: { n } });
              }}
              onRenameQuestion={(n, t) => editQuestion(n, { title: t }).catch((e: Error) => setNotice(e.message))}
              onDeleteQuestion={(n) => deleteQuestion(n).catch((e: Error) => setNotice(e.message))}
              onRenameDraft={(id, t) => setWork((w) => ({ ...w, drafts: w.drafts.map((d) => (d.id === id ? { ...d, title: t } : d)) }))}
              onDeleteDraft={deleteDraft} />
            <StatusLegend />
          </nav>
        ) : null}

        <main className="editor" aria-label={active ? label(active) : "Editor"}>
          <TabBar tabs={shownTabs} active={active} label={label} isDirty={isDirtyTab} preview={preview}
            onMove={moveTab} onActivate={openTab} onClose={closeTab}
            lead={navOpen ? null : (
              <button type="button" className="icon-btn tab-lead" aria-label="Vis navigation (Alt+1)" title="Vis navigation (Alt+1)"
                onClick={() => setNavOpen("open")}><PanelIcon side="left" /></button>
            )}
            onRenumber={(n, to) => editQuestion(n, { n: to })} />
          {notice ? (
            <p className="save-error save-error--info" role="status">
              {notice}<button type="button" className="link-btn" onClick={() => setNotice(null)}>Luk</button>
            </p>
          ) : null}
          {active === "pdf" ? (
            <PdfView setId={setId} pages={initialSet.pages} questions={questions} snip={snip} jump={pdfJump}
              onSnipMode={(on) => setSnip({ on, target: on ? snip.target : null })} nextN={nextN()}
              onCut={async (page, box, n, qTitle) => {
                if (snip.target) await recut(snip.target.n, page, box);
                else await addQuestion({ n, title: qTitle, page, box });
                setSnip({ on: false, target: null });
              }}
              onOpenQuestion={(n) => openTab(`q:${n}`)} />
          ) : activeQ ? (
            <QuestionPage key={activeQ.n} {...pageProps} q={activeQ} hasPdf={hasPdf}
              prev={questions[questions.indexOf(activeQ) - 1]} next={questions[questions.indexOf(activeQ) + 1]}
              index={questions.indexOf(activeQ)} total={questions.length}
              blocks={pageOf(`q:${activeQ.n}`)} onBlocks={(b) => setPage(`q:${activeQ.n}`, b)}
              answer={work.answers[String(activeQ.n)] ?? ""} answerKey={work.keys[String(activeQ.n)] ?? ""}
              topics={pageTopics}
              onTopics={(ids) => patch({ topics: { ...work.topics, [String(activeQ.n)]: ids } })}
              onQuestion={(q) => setQuestions((qs) => qs.map((x) => (x.n === q.n ? q : x)))}
              onAnswer={(a) => patch({ answers: { ...work.answers, [String(activeQ.n)]: a } })}
              onKey={(k) => patch({ keys: { ...work.keys, [String(activeQ.n)]: k } })}
              onShowInPdf={() => { if (activeQ.page) setPdfJump({ page: activeQ.page, t: Date.now() }); openTab("pdf"); }}
              onRecut={() => { openTab("pdf"); if (activeQ.page) setPdfJump({ page: activeQ.page, t: Date.now() }); setSnip({ on: true, target: { n: activeQ.n } }); }}
              onEdit={(c) => editQuestion(activeQ.n, c)}
              onDelete={() => deleteQuestion(activeQ.n)}
              onGo={(n) => openTab(`q:${n}`)} />
          ) : activeDraft ? (
            <DraftPage key={activeDraft.id} {...pageProps} draft={activeDraft} questions={questions}
              topics={pageTopics} blocks={pageOf(`d:${activeDraft.id}`)} onBlocks={(b) => setPage(`d:${activeDraft.id}`, b)}
              onChange={(d) => setWork((w) => ({ ...w, drafts: w.drafts.map((y) => (y.id === d.id ? d : y)) }))}
              onDelete={() => deleteDraft(activeDraft.id)} />
          ) : activeFormula?.formula ? (
            <FormulaFocus key={active!} topicId={activeFormula.topic.id} formula={activeFormula.formula}
              table={activeFormula.formula.table ? activeFormula.topic.tables?.[activeFormula.formula.table] : undefined} />
          ) : (
            <EmptyEditor hasPdf={hasPdf} onPdf={() => openTab("pdf")} onNew={() => void newQuestion()} />
          )}
        </main>

        {tool ? (
          <ToolWindow tool={tool} onClose={() => openTool(null)} topics={allTopics} pageTopics={pageTopics} target={target}
            free={free} setFree={setFree} solverPages={solverPages} onOpenPage={openTab} onOpenFormula={openTab}
            searchFocus={searchFocus} />
        ) : null}
        <ToolStrip open={tool} onToggle={toggleTool} />
      </div>

      {leaveAsk ? <Confirm ask={leaveAsk} onClose={() => setLeaveAsk(null)} /> : null}
      {fileMenu ? (
        <FileMenu view={fileMenu} onClose={() => setFileMenu(null)} current={{
          id: setId, title, filename: initialSet.filename ?? "", pages: initialSet.pages,
          questions: questions.length, answered, checked: checked.length, right, drafts: work.drafts.length,
          dirty, saving: saveState.kind === "saving", savedAt: saveState.at,
          save, rename: (t) => examsetsApi.rename(setId, t).then((x) => setTitle(x.title)),
        }} />
      ) : null}

      <footer className="statusbar">
        <span className="crumbs">
          <Link to="/">Forside</Link><span aria-hidden>›</span><span>{title}</span>
          {active ? <><span aria-hidden>›</span><span>{label(active)}</span></> : null}
        </span>
        <span className="statusbar-hint">
          {active === "pdf" ? "K klip opgave ud · " : pageKey ? "/ indsæt · " : ""}Alt+F fil · Ctrl+S gem · Alt+←/→ opgaver · Alt+1/Alt+2 paneler
        </span>
      </footer>
    </div>
  );
}

function SaveStatus({ state, dirty, onRetry }: {
  state: { kind: "idle" | "saving" | "saved" | "error"; at?: number; msg?: string }; dirty: boolean; onRetry: () => void;
}) {
  if (state.kind === "error")
    return (
      <span className="save-status save-status--error" role="alert">
        Kunne ikke gemme – <button type="button" className="link-btn" onClick={onRetry}>prøv igen</button>
      </span>
    );
  if (state.kind === "saving") return <span className="save-status" aria-live="polite">Gemmer …</span>;
  if (dirty) return <span className="save-status save-status--dirty" aria-live="polite">Ikke gemt</span>;
  if (state.at) {
    const t = new Date(state.at * 1000);
    return <span className="save-status" aria-live="polite">Gemt {t.toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" })}</span>;
  }
  return null;
}

// ------------------------------------------------------------------------------- left tool window

function Progress({ answered, total, checked, right }: { answered: number; total: number; checked: number; right: number }) {
  const pct = total ? Math.round((100 * answered) / total) : 0;
  const label = `${answered} af ${total} besvaret`;
  return (
    <div className="set-progress">
      <div className="set-progress-head">
        <strong>{answered}</strong><span>af {total} besvaret</span><span className="spacer" /><span className="mono">{pct} %</span>
      </div>
      <span className="meter" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </span>
      {checked ? <span className="set-progress-sub">{right} {right === 1 ? "rigtig" : "rigtige"} af {checked} med facit</span> : null}
    </div>
  );
}

function LocalFooter() {
  return <div className="tw-footer"><LockIcon />Gemmes kun på denne computer</div>;
}

function StatusLegend() {
  return (
    <div className="tree-legend" aria-label="Forklaring">
      <span><span className="q-status q-status--new" />ikke besvaret</span>
      <span><span className="q-status q-status--done" />besvaret</span>
      <span><span className="q-status q-status--right" />rigtigt</span>
      <span><span className="q-status q-status--wrong" />forkert</span>
    </div>
  );
}

/** Ring = not answered; filled = answered (blue), right (green) or wrong (red), with the chosen letter. */
function StatusIcon({ answer, answerKey }: { answer?: string; answerKey?: string }) {
  if (answer && answerKey) {
    const ok = answer === answerKey;
    return <span className={`q-status q-status--${ok ? "right" : "wrong"}`} title={ok ? `Rigtigt (${answer})` : `Forkert: ${answer}, facit ${answerKey}`}>{answer}</span>;
  }
  if (answer) return <span className="q-status q-status--done" title={`Besvaret ${answer}`}>{answer}</span>;
  return <span className="q-status q-status--new" title="Ikke besvaret" />;
}

type TreeGroup = "q" | "d" | "pdf";

function useCollapsed(): [Set<TreeGroup>, (g: TreeGroup) => void] {
  const [c, setC] = useState<Set<TreeGroup>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("physix.tree.collapsed") ?? "[]")); } catch { return new Set(); }
  });
  const toggle = (g: TreeGroup) => setC((old) => {
    const next = new Set(old);
    if (next.has(g)) next.delete(g); else next.add(g);
    try { localStorage.setItem("physix.tree.collapsed", JSON.stringify([...next])); } catch { /* the choice holds for this visit */ }
    return next;
  });
  return [c, toggle];
}

function SetTree(props: {
  questions: ExamQuestion[]; work: Work; sel: Key; setSel: (k: Key) => void; onOpen: (k: Key) => void;
  onNewQuestion: () => void; onSnip: () => void; onNewDraft: (question: number | null) => void;
  hasPdf: boolean; pdfLabel: string; pdfPages: number; isDirty: (k: Key) => boolean;
  onRecut: (n: number) => void; onRenameQuestion: (n: number, title: string) => void; onDeleteQuestion: (n: number) => void;
  onRenameDraft: (id: string, title: string) => void; onDeleteDraft: (id: string) => void;
}) {
  const { questions, work, sel, setSel, onOpen, onNewQuestion, onSnip, onNewDraft, hasPdf, pdfLabel, pdfPages, isDirty } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [collapsed, toggle] = useCollapsed();
  const [menu, setMenu] = useState<{ k: Key; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<Key | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);

  const groupOf = (k: Key): TreeGroup => (k.startsWith("q:") ? "q" : k.startsWith("d:") ? "d" : "pdf");
  const keys = [
    ...(collapsed.has("q") ? [] : questions.map((q) => `q:${q.n}`)),
    ...(collapsed.has("d") ? [] : work.drafts.map((d) => `d:${d.id}`)),
    ...(hasPdf && !collapsed.has("pdf") ? ["pdf"] : []),
  ];
  const domId = (k: Key) => `row-${k.replace(/[^a-z0-9]/gi, "-")}`;
  const nameOf = (k: Key) => {
    if (k.startsWith("q:")) { const q = questions.find((x) => `q:${x.n}` === k); return q?.title || `Opgave ${q?.n}`; }
    if (k.startsWith("d:")) return work.drafts.find((d) => `d:${d.id}` === k)?.title || "Kladde";
    return pdfLabel;
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu]);

  const askDelete = (k: Key) => {
    if (k.startsWith("q:")) {
      const n = Number(k.slice(2));
      setAsk({
        title: `Slet opgave ${n}?`, ok: "Slet", danger: true,
        text: "Siden, dit svar og facit slettes. Kladder knyttet til opgaven bliver, men mister koblingen.",
        run: () => props.onDeleteQuestion(n),
      });
    } else if (k.startsWith("d:")) {
      const id = k.slice(2);
      setAsk({ title: `Slet «${nameOf(k)}»?`, ok: "Slet", danger: true, text: "Kladden og alt på den slettes.", run: () => props.onDeleteDraft(id) });
    }
  };
  const finishRename = (k: Key, v: string) => {
    setRenaming(null);
    const t = v.trim();
    if (k.startsWith("q:")) {
      const q = questions.find((x) => `q:${x.n}` === k);
      if (q && t !== (q.title ?? "")) props.onRenameQuestion(q.n, t);
    } else if (k.startsWith("d:") && t) props.onRenameDraft(k.slice(2), t);
    ref.current?.focus();
  };

  function onKey(e: KeyboardEvent) {
    if (renaming) return;
    const i = keys.indexOf(sel);
    if (e.key === "ArrowDown") setSel(keys[Math.min(i + 1, keys.length - 1)] ?? sel);
    else if (e.key === "ArrowUp") setSel(keys[Math.max(i - 1, 0)] ?? sel);
    else if (e.key === "Enter") onOpen(sel);
    else if (e.key === "Delete" && sel !== "pdf") askDelete(sel);
    else if (e.key === "F2" && sel !== "pdf") setRenaming(sel);
    else if (e.key === "ArrowLeft" && !collapsed.has(groupOf(sel))) toggle(groupOf(sel));
    else if (e.key === "ArrowRight" && collapsed.has(groupOf(sel))) toggle(groupOf(sel));
    else return;
    e.preventDefault();
  }

  const menuFor = (k: Key) => {
    const q = k.startsWith("q:") ? Number(k.slice(2)) : null;
    const item = (label: string, run: () => void, extra?: { kbd?: string; danger?: boolean }) => (
      <button type="button" role="menuitem" className={extra?.danger ? "danger" : ""} onClick={() => { setMenu(null); run(); }}>
        {label}{extra?.kbd ? <kbd>{extra.kbd}</kbd> : null}
      </button>
    );
    return (
      <div className="pop-menu tree-menu" role="menu" aria-label={`Handlinger for ${nameOf(k)}`}
        style={{ left: menu!.x, top: menu!.y }} onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setMenu(null); ref.current?.focus(); } }}>
        {item("Åbn", () => onOpen(k), { kbd: "Enter" })}
        {k !== "pdf" ? item("Omdøb …", () => setRenaming(k), { kbd: "F2" }) : null}
        {q !== null && hasPdf ? item("Klip ud igen", () => props.onRecut(q)) : null}
        {q !== null ? item("Ny kladde til opgaven", () => onNewDraft(q)) : null}
        {k !== "pdf" ? <div className="pop-menu-sep" /> : null}
        {q !== null ? item("Slet opgave …", () => askDelete(k), { kbd: "Del", danger: true }) : null}
        {k.startsWith("d:") ? item("Slet kladde …", () => askDelete(k), { kbd: "Del", danger: true }) : null}
      </div>
    );
  };

  const openMenu = (k: Key, el: HTMLElement, at?: { x: number; y: number }) => {
    const box = ref.current!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    setSel(k);
    setMenu({ k, x: (at?.x ?? r.right - 200) - box.left, y: (at?.y ?? r.bottom + 2) - box.top + ref.current!.scrollTop });
  };

  const row = (k: Key, icon: ReactNode, name: ReactNode, extra?: ReactNode) => (
    <div key={k} id={domId(k)} role="option" aria-selected={k === sel} data-key={k}
      className={`tree-row tree-row--q${k === sel ? " tree-row--selected" : ""}${menu?.k === k ? " tree-row--menu" : ""}`}
      onClick={() => onOpen(k)}
      onContextMenu={(e) => { e.preventDefault(); openMenu(k, e.currentTarget, { x: e.clientX, y: e.clientY }); }}>
      {icon}
      {renaming === k ? (
        <input className="tree-rename" autoFocus aria-label="Nyt navn" defaultValue={k.startsWith("q:") ? questions.find((x) => `q:${x.n}` === k)?.title ?? "" : nameOf(k)}
          placeholder={k.startsWith("q:") ? "Titel på opgaven" : "Navn"}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => finishRename(k, e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") { setRenaming(null); ref.current?.focus(); }
          }} />
      ) : name}
      {extra}
      {isDirty(k) ? <span className="tree-dirty" title="Ikke gemt" aria-label="ikke gemt" /> : null}
      {(
        <button type="button" className="tree-more" aria-label={`Flere handlinger for ${nameOf(k)}`} aria-haspopup="menu"
          aria-expanded={menu?.k === k} tabIndex={-1}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); if (menu?.k === k) setMenu(null); else openMenu(k, e.currentTarget); }}>⋯</button>
      )}
    </div>
  );
  const group = (g: TreeGroup, label: string, count: number | null, buttons: ReactNode, rows: ReactNode, summary?: string) => (
    <div className={`tree-group${collapsed.has(g) ? " is-collapsed" : ""}`} role="group" aria-label={label}>
      <div className="tree-group-label">
        <button type="button" className="tree-group-toggle" aria-expanded={!collapsed.has(g)} onClick={() => toggle(g)}>
          <svg className="tree-chevron" viewBox="0 0 16 16" aria-hidden><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {label}{count !== null ? <span className="tree-group-count">{count}</span> : null}
          {collapsed.has(g) && summary ? <span className="tree-group-summary">{summary}</span> : null}
        </button>
        {buttons}
      </div>
      {collapsed.has(g) ? null : rows}
    </div>
  );
  const answeredN = questions.filter((q) => work.answers[String(q.n)]).length;

  return (
    <div className="tree" role="listbox" aria-label="Opgaver og kladder" tabIndex={0} ref={ref} onKeyDown={onKey}
      aria-activedescendant={keys.includes(sel) ? domId(sel) : undefined}>
      {group("q", "Opgaver", questions.length, <>
        {hasPdf ? (
          <button type="button" className="tree-group-add" onClick={onSnip} title="Klip opgave ud af PDF'en (K)" aria-label="Klip opgave ud af PDF'en">
            <ScissorsIcon />
          </button>
        ) : null}
        <button type="button" className="tree-group-add" onClick={onNewQuestion} title="Ny side (Alt+N)" aria-label="Ny side (opgave)">
          <PlusIcon />
        </button>
      </>, questions.length ? (
        questions.map((q) => {
          const blocks = work.pages[`q:${q.n}`];
          return row(`q:${q.n}`,
            <StatusIcon answer={work.answers[String(q.n)]} answerKey={work.keys[String(q.n)]} />,
            <><span className="q-num">{q.n}</span><span className="tree-row-name">{q.title || plainText(pageText(blocks)).slice(0, 48) || `Opgave ${q.n}`}</span></>,
            hasTools(blocks) ? <span className="q-tool" title="Har et værktøj på siden"><span className="node-icon" aria-hidden>f</span></span> : null);
        })
      ) : (
        <p className="tree-empty">
          {hasPdf ? <>Ingen opgaver endnu. Åbn PDF'en, tryk <kbd>K</kbd> og træk en ramme om en opgave – eller lav en side med <strong>+</strong>.</>
            : <>Ingen sider endnu. Lav en side pr. spørgsmål med <strong>+</strong>.</>}
        </p>
      ), `${answeredN} besvaret`)}
      {group("d", "Kladder", work.drafts.length, (
        <button type="button" className="tree-group-add" onClick={() => onNewDraft(null)} aria-label="Ny kladde (Alt+Shift+N)" title="Ny kladde (Alt+Shift+N)">
          <PlusIcon />
        </button>
      ), work.drafts.map((d) => row(`d:${d.id}`, <DocIcon draft />, <span className="tree-row-name">{d.title || "Kladde"}</span>,
        <>
          {hasTools(work.pages[`d:${d.id}`]) ? <span className="q-tool" title="Har et værktøj på siden"><span className="node-icon" aria-hidden>f</span></span> : null}
          {d.question ? <span className="q-linked" title={`Knyttet til opgave ${d.question}`}>{d.question}</span> : null}
        </>)))}
      {hasPdf ? group("pdf", "PDF", null, null,
        row("pdf", <PdfIcon />, <span className="tree-row-name">{pdfLabel}</span>, <span className="tree-row-meta">{pdfPages} s.</span>)) : null}
      {menu ? menuFor(menu.k) : null}
      {ask ? <Confirm ask={ask} onClose={() => { setAsk(null); ref.current?.focus(); }} /> : null}
    </div>
  );
}

// ------------------------------------------------------------------------------- tab bar

function TabBar(props: {
  tabs: Key[]; active: Key | null; label: (k: Key) => string; isDirty: (k: Key) => boolean;
  onActivate: (k: Key) => void; onClose: (k: Key) => void;
  onRenumber: (n: number, to: number) => Promise<void>; lead?: ReactNode;
  preview: Key | null; onMove: (k: Key, before: Key | null) => void;
}) {
  const { tabs, active, label, isDirty, onActivate, onClose, onRenumber, lead, preview, onMove } = props;
  const [dragOver, setDragOver] = useState<Key | "end" | null>(null);
  const TAB_MIME = "application/x-physix-tab";
  const isTabDrag = (e: React.DragEvent) => e.dataTransfer.types.includes(TAB_MIME);
  const ref = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<Key | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const finishRename = (k: Key, value: string) => {
    setEditing(null);
    const from = Number(k.slice(2));
    const to = Number(value.replace(/\D/g, ""));
    if (!to || to === from) return;
    onRenumber(from, to).catch((e: Error) => setRenameError(e.message));
  };
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  function onKey(e: KeyboardEvent, k: Key) {
    const i = tabs.indexOf(k);
    let to: Key | undefined;
    if (e.key === "ArrowRight") to = tabs[(i + 1) % tabs.length];
    else if (e.key === "ArrowLeft") to = tabs[(i - 1 + tabs.length) % tabs.length];
    else if (e.key === "Delete") {
      e.preventDefault();
      onClose(k);
      return;
    } else return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    onActivate(to);
    window.setTimeout(() => ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  }

  return (
    <div className="tabs tabs--exam">
      {lead}
      <div className={`tab-strip${dragOver === "end" ? " tab-strip--drop-end" : ""}`} role="tablist" aria-label="Åbne faner" ref={ref}
        onDragOver={(e) => { if (isTabDrag(e)) { e.preventDefault(); if (e.target === e.currentTarget) setDragOver("end"); } }}
        onDragLeave={(e) => { if (e.target === e.currentTarget) setDragOver(null); }}
        onDrop={(e) => {
          if (!isTabDrag(e)) return;
          e.preventDefault();
          e.stopPropagation();
          setDragOver(null);
          if (e.target === e.currentTarget) onMove(e.dataTransfer.getData(TAB_MIME), null);
        }}>
        {tabs.map((k) => {
          const dirty = isDirty(k);
          const on = k === active;
          return (
            <div key={k} role="tab" aria-selected={on} tabIndex={on ? 0 : -1}
              title={k === preview ? `${label(k)} – midlertidig: dobbeltklik eller træk fanen for at beholde den` : label(k)}
              className={`tab tab--closable${on ? " tab--active" : ""}${dirty ? " tab--dirty" : ""}${k === preview ? " tab--preview" : ""}${dragOver === k ? " tab--drop" : ""}`}
              draggable={editing !== k}
              onDragStart={(e) => { e.dataTransfer.setData(TAB_MIME, k); e.dataTransfer.effectAllowed = "move"; }}
              onDragEnd={(e) => {
                setDragOver(null);
                // dragging the temporary tab keeps it, also when it is let go outside the tab bar
                if (k === preview && e.dataTransfer.dropEffect === "none") onMove(k, null);
              }}
              onDragOver={(e) => { if (isTabDrag(e)) { e.preventDefault(); e.stopPropagation(); setDragOver(k); } }}
              onDrop={(e) => {
                if (!isTabDrag(e)) return;
                e.preventDefault();
                e.stopPropagation();
                setDragOver(null);
                const from = e.dataTransfer.getData(TAB_MIME);
                onMove(from, from === k ? tabs[tabs.indexOf(k) + 1] ?? null : k);
              }}
              onDoubleClick={() => { if (k === preview) onMove(k, null); }}
              onClick={() => onActivate(k)}
              onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); onClose(k); } }}
              onKeyDown={(e) => onKey(e, k)}>
              {k === "pdf" ? <PdfIcon /> : k.startsWith("f:") ? <span className="node-icon" aria-hidden>f</span> : <DocIcon draft={k.startsWith("d:")} />}
              {editing === k ? (
                <span className="tab-label tab-label--edit" onClick={(e) => e.stopPropagation()}>
                  Opgave{" "}
                  <input className="tab-rename mono" defaultValue={k.slice(2)} autoFocus aria-label="Spørgsmålsnummer"
                    onFocus={(e) => e.target.select()}
                    onBlur={(e) => finishRename(k, e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      if (e.key === "Escape") setEditing(null);
                    }} />
                </span>
              ) : (
                <span className="tab-label" title={k.startsWith("q:") ? "Dobbeltklik for at skrive spørgsmålets nummer" : undefined}
                  onDoubleClick={(e) => { if (k.startsWith("q:")) { e.stopPropagation(); setRenameError(null); setEditing(k); } }}>
                  {label(k)}
                </span>
              )}
              {dirty ? <span className="sr-only">(ikke gemt)</span> : null}
              <button type="button" className="tab-close" tabIndex={-1} aria-label={`Luk ${label(k)}`}
                onClick={(e) => { e.stopPropagation(); onClose(k); }}>
                <span className="tab-dot" aria-hidden />
                <CloseIcon />
              </button>
            </div>
          );
        })}
      </div>
      {renameError ? <span className="tab-error" role="alert">{renameError}</span> : null}
    </div>
  );
}

// ------------------------------------------------------------------------------- the PDF and the scissors

type Drag = { page: number; x0: number; y0: number; x1: number; y1: number };

function PdfView(props: {
  setId: string; pages: number; questions: ExamQuestion[]; snip: { on: boolean; target: SnipTarget };
  jump: { page: number; t: number } | null; nextN: number;
  onSnipMode: (on: boolean) => void; onCut: (page: number, box: Box, n?: number, title?: string) => Promise<void>;
  onOpenQuestion: (n: number) => void;
}) {
  const { setId, pages, questions, snip, jump, nextN, onSnipMode, onCut, onOpenQuestion } = props;
  const [zoom, setZoom] = useState(100);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [pending, setPending] = useState<Drag | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (jump) pageRefs.current[jump.page - 1]?.scrollIntoView({ block: "start" });
  }, [jump]);
  useEffect(() => {
    if (!snip.on) { setDrag(null); setPending(null); }
  }, [snip.on]);
  useEffect(() => {
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && snip.on && !pending) onSnipMode(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [snip.on, pending, onSnipMode]);

  const frac = (e: ReactMouseEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  return (
    <div className="pdfview">
      <div className="pdf-toolbar" role="toolbar" aria-label="PDF">
        <button type="button" className={`btn btn--small${snip.on ? " btn--on" : ""}`} aria-pressed={snip.on}
          onClick={() => onSnipMode(!snip.on)} title="Klip opgave ud (K)">
          <ScissorsIcon />{snip.target ? `Klip opgave ${snip.target.n} ud igen` : "Klip opgave ud"}<kbd>K</kbd>
        </button>
        {snip.on ? <span className="muted small">Træk en ramme om opgaven · <kbd>Esc</kbd> stopper</span> : null}
        <span className="spacer" />
        <button type="button" className="icon-btn" aria-label="Zoom ud" onClick={() => setZoom((z) => Math.max(50, z - 10))}>−</button>
        <span className="mono small" aria-live="polite">{zoom} %</span>
        <button type="button" className="icon-btn" aria-label="Zoom ind" onClick={() => setZoom((z) => Math.min(200, z + 10))}>+</button>
        <span className="muted small">{pages} sider</span>
      </div>
      <div className={`pdf-pages${snip.on ? " pdf-pages--snip" : ""}`} ref={scroller}>
        {Array.from({ length: pages }, (_, i) => i + 1).map((p) => {
          const frames = questions.filter((q) => q.page === p && q.box);
          const live = drag?.page === p ? drag : pending?.page === p ? pending : null;
          return (
            <div key={p} className="pdf-page" style={{ width: `${zoom * 8}px` }} ref={(el) => { pageRefs.current[p - 1] = el; }}
              aria-label={`Side ${p}`}
              onMouseDown={(e) => {
                if (!snip.on || pending || e.button !== 0) return;
                e.preventDefault();
                const { x, y } = frac(e, e.currentTarget);
                setDrag({ page: p, x0: x, y0: y, x1: x, y1: y });
              }}
              onMouseMove={(e) => {
                if (!drag || drag.page !== p) return;
                const { x, y } = frac(e, e.currentTarget);
                setDrag({ ...drag, x1: x, y1: y });
              }}
              onMouseUp={() => {
                if (!drag) return;
                const big = Math.abs(drag.x1 - drag.x0) > 0.02 && Math.abs(drag.y1 - drag.y0) > 0.01;
                setDrag(null);
                if (big) setPending(drag);
              }}>
              <img src={examsetsApi.img(setId, `p${p}.png`)} alt={`Side ${p}`} loading={p > 3 ? "lazy" : "eager"} draggable={false} />
              <span className="pdf-page-no">{p}</span>
              {frames.map((q) => {
                const [l, t, r, b] = q.box!;
                return (
                  <button key={q.n} type="button" className="pdf-frame" title={`Åbn opgave ${q.n}`}
                    style={{ left: `${l * 100}%`, top: `${t * 100}%`, width: `${(r - l) * 100}%`, height: `${(b - t) * 100}%` }}
                    onMouseDown={(e) => { if (!snip.on) e.stopPropagation(); }}
                    onClick={() => !snip.on && onOpenQuestion(q.n)}>
                    <span className="pdf-frame-label">Opgave {q.n}</span>
                  </button>
                );
              })}
              {live ? (
                <div className="pdf-sel" style={{
                  left: `${Math.min(live.x0, live.x1) * 100}%`, top: `${Math.min(live.y0, live.y1) * 100}%`,
                  width: `${Math.abs(live.x1 - live.x0) * 100}%`, height: `${Math.abs(live.y1 - live.y0) * 100}%`,
                }} />
              ) : null}
              {pending?.page === p ? (
                <CutPopover drag={pending} recutN={snip.target?.n} nextN={nextN}
                  onCancel={() => setPending(null)}
                  onSave={async (n, title) => {
                    const box: Box = [Math.min(pending.x0, pending.x1), Math.min(pending.y0, pending.y1),
                      Math.max(pending.x0, pending.x1), Math.max(pending.y0, pending.y1)];
                    await onCut(p, box, n, title);
                    setPending(null);
                  }} />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CutPopover({ drag, recutN, nextN, onSave, onCancel }: {
  drag: Drag; recutN?: number; nextN: number; onSave: (n: number, title: string) => Promise<void>; onCancel: () => void;
}) {
  const [n, setN] = useState(String(recutN ?? nextN));
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.select(), []);

  async function submit() {
    const num = Number(n);
    if (!Number.isInteger(num) || num < 1) {
      setError("Skriv et opgavenummer, fx 7.");
      return;
    }
    try {
      await onSave(num, title);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const left = Math.min(drag.x0, drag.x1) * 100;
  const top = Math.max(drag.y0, drag.y1) * 100;
  return (
    <div className="cut-pop" role="dialog" aria-label="Gem opgave" style={{ left: `${Math.min(left, 60)}%`, top: `calc(${top}% + 6px)` }}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); void submit(); }
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
      }}>
      {recutN ? (
        <p className="cut-pop-title">Nyt udsnit til opgave {recutN}</p>
      ) : (
        <div className="cut-pop-fields">
          <label><span>Nummer</span><input ref={first} className="mono" value={n} onChange={(e) => setN(e.target.value)} inputMode="numeric" /></label>
          <label className="grow"><span>Titel (valgfri)</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="fx Frys en liter vand" /></label>
        </div>
      )}
      {error ? <p className="cut-pop-error" role="alert">{error}</p> : null}
      <div className="cut-pop-actions">
        <button type="button" className="btn btn--small" onClick={onCancel}>Annullér</button>
        <button type="button" className="btn btn--small btn--primary" onClick={() => void submit()} autoFocus={!!recutN}>
          {recutN ? "Gem udsnit" : "Gem opgave"}
        </button>
      </div>
    </div>
  );
}// ------------------------------------------------------------------------------- a page (question or draft)

type PageCommon = {
  setId: string; allTopics: Topic[]; formulas: boolean; apiRef: MutableRefObject<PageApi | null>;
  onFormula: () => void; onOpenInPanel: (b: Block) => void;
  blocks: Block[]; onBlocks: (b: Block[]) => void; topics: Topic[];
};

/** Images pasted while no field has focus go to the end of the page. */
function usePagePaste(apiRef: MutableRefObject<PageApi | null>, upload: (f: File) => Promise<string>, onError: (m: string) => void) {
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) return;
      const images = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (!images.length) return;
      e.preventDefault();
      void (async () => {
        for (const f of images) {
          try {
            apiRef.current?.insertText(`![](${await upload(f)})\n`);
          } catch (err) {
            onError((err as Error).message);
          }
        }
      })();
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [apiRef, upload, onError]);
}

/** The "⋯" menu at the top right of a page. */
function PageMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div className="tb-pop" ref={ref}>
      <button type="button" className="icon-btn" aria-label="Flere handlinger for siden" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}><MoreIcon /></button>
      {open ? (
        <div className="pop-menu pop-menu--right" role="menu" onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
          {items.map((it, i) => (
            <button key={it.label} type="button" role="menuitem" autoFocus={i === 0} className={it.danger ? "danger" : undefined}
              onClick={() => { setOpen(false); it.onClick(); }}>{it.label}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function QuestionPage(props: PageCommon & {
  q: ExamQuestion; index: number; total: number; prev?: ExamQuestion; next?: ExamQuestion; hasPdf: boolean;
  answer: string; answerKey: string;
  onAnswer: (a: string) => void; onKey: (k: string) => void; onTopics: (ids: string[]) => void;
  onQuestion: (q: ExamQuestion) => void;
  onShowInPdf: () => void; onRecut: () => void; onEdit: (c: { n?: number; title?: string }) => Promise<void>;
  onDelete: () => Promise<void>; onGo: (n: number) => void;
}) {
  const { setId, q, prev, next, answer, answerKey, hasPdf, allTopics, topics, blocks, onBlocks } = props;
  const [imgError, setImgError] = useState<string | null>(null);
  const [title, setTitle] = useState(q.title);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const resolveImage = useCallback((name: string) => examsetsApi.img(setId, name), [setId]);
  const uploadImage = useCallback(
    async (f: File) => {
      const updated = await examsetsApi.addImage(setId, q.n, f);
      props.onQuestion(updated);
      return updated.images![updated.images!.length - 1];
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setId, q.n],
  );
  usePagePaste(props.apiRef, uploadImage, setImgError);

  // screenshots from before the page editor were kept in a list: put the ones not on the page at its end, once
  useEffect(() => {
    const text = pageText(blocks);
    const loose = (q.images ?? []).filter((name) => !text.includes(`(${name})`));
    if (loose.length) onBlocks(normalize([...blocks, textBlock(loose.map((n) => `![](${n})`).join("\n\n"))]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commitTitle = () => {
    if (title.trim() !== q.title) props.onEdit({ title }).catch((e: Error) => setEditError(e.message));
  };
  const menu = [
    ...(q.crop ? [{ label: "Vis i PDF", onClick: props.onShowInPdf }] : []),
    ...(hasPdf ? [{ label: q.crop ? "Klip ud igen" : "Klip ud i PDF'en", onClick: props.onRecut }] : []),
    { label: "Slet opgave …", onClick: () => setConfirmDelete(true), danger: true },
  ];

  return (
    <div className="qview">
      <div className="page-scroll">
        <article className="page" aria-label={`Opgave ${q.n}`}>
          <header className="page-head">
            <input className="page-title" aria-label="Titel" placeholder={`Opgave ${q.n}`} value={title}
              onChange={(e) => setTitle(e.target.value)} onBlur={commitTitle}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
            <PageMenu items={menu} />
          </header>
          <TopicChips all={allTopics} picked={topics} onChange={props.onTopics} />
          {editError ? <p className="cut-pop-error" role="alert">{editError}</p> : null}
          {confirmDelete ? (
            <div className="page-confirm" role="alert">
              <span className="small">Slet opgave {q.n}? Svar, facit og siden forsvinder. Kladder beholdes.</span>
              <button type="button" className="btn btn--small" onClick={() => setConfirmDelete(false)} autoFocus>Annullér</button>
              <button type="button" className="btn btn--small btn--danger" onClick={() => void props.onDelete()}>Slet opgave</button>
            </div>
          ) : null}

          {q.crop ? (
            <figure className="qview-figure">
              <img src={examsetsApi.img(setId, q.crop)} alt={`Opgave ${q.n}, klippet ud af side ${q.page}`} />
              <figcaption>
                Udsnit fra side {q.page} ·{" "}
                <button type="button" className="link-btn" onClick={props.onShowInPdf}>Vis i PDF</button> ·{" "}
                <button type="button" className="link-btn" onClick={props.onRecut}>Klip ud igen</button>
              </figcaption>
            </figure>
          ) : null}

          <PageEditor blocks={blocks} onChange={onBlocks} pageLabel={`Opgave ${q.n}`}
            topics={topics.length ? topics : allTopics} resolveImage={resolveImage} onImage={uploadImage}
            apiRef={props.apiRef} onFormula={props.onFormula} onOpenInPanel={props.onOpenInPanel}
            placeholder="Skriv spørgsmålet her … Tryk / for at indsætte et værktøj" />
          {imgError ? <p className="cut-pop-error" role="alert">{imgError}</p> : null}

          <AnswerLine n={q.n} answer={answer} answerKey={answerKey} onAnswer={props.onAnswer} onKey={props.onKey} />
        </article>
      </div>

      <nav className="qview-nav" aria-label="Opgaver">
        <button type="button" className="link-btn" disabled={!prev} onClick={() => prev && props.onGo(prev.n)}>
          ← {prev ? `Opgave ${prev.n}` : "Første opgave"}
        </button>
        <span className="muted" aria-hidden>|</span>
        <button type="button" className="link-btn" disabled={!next} onClick={() => next && props.onGo(next.n)}>
          {next ? `Opgave ${next.n}` : "Sidste opgave"} →
        </button>
        <span className="spacer" />
        <span className="muted small"><kbd>Alt+←</kbd> <kbd>Alt+→</kbd> forrige / næste opgave</span>
      </nav>
    </div>
  );
}

/** "Mit svar" A–J, the answer key, and the verdict – one line at the bottom of a question page. */
function AnswerLine({ n, answer, answerKey, onAnswer, onKey }: {
  n: number; answer: string; answerKey: string; onAnswer: (a: string) => void; onKey: (k: string) => void;
}) {
  const picked = answer ? answer.split(",") : [];
  const keyLetters = answerKey ? answerKey.split(",") : [];
  const verdict = answer && answerKey ? (answer === answerKey ? "right" : "wrong") : null;
  const toggle = useCallback(
    (k: string) => {
      const cur = answer ? answer.split(",") : [];
      onAnswer((cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]).sort().join(","));
    },
    [answer, onAnswer],
  );
  // A–J pick an answer when you are not typing somewhere
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.closest("input, textarea, select, [contenteditable], [role=button], .embed, .toolwin")) return;
      const k = e.key.toUpperCase();
      if (k.length === 1 && LETTERS.includes(k)) {
        e.preventDefault();
        toggle(k);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  return (
    <section className="answer-line" aria-labelledby={`ans-${n}`}>
      <h2 id={`ans-${n}`}>Mit svar</h2>
      <div className="answer-row" role="group" aria-labelledby={`ans-${n}`}>
        {LETTERS.map((k) => {
          const mine = picked.includes(k);
          const state = verdict && mine ? (keyLetters.includes(k) ? " option--right" : " option--wrong") : mine ? " option--picked" : "";
          return (
            <button key={k} type="button" role="checkbox" aria-checked={mine} className={`letter${state}`} onClick={() => toggle(k)}>
              {k}
            </button>
          );
        })}
      </div>
      <label className="answer-key">
        <span>Facit</span>
        <input className="mono" value={answerKey} placeholder="fx C eller A,D" aria-label="Facit"
          onChange={(e) => onKey(e.target.value.toUpperCase().replace(/[^A-J,\s]/g, ""))}
          onBlur={(e) => onKey([...new Set(e.target.value.toUpperCase().match(/[A-J]/g) ?? [])].sort().join(","))} />
      </label>
      {verdict ? (
        <span className={`check-${verdict === "right" ? "ok" : "bad"}`} aria-live="polite">
          {verdict === "right" ? "Rigtigt!" : "Forkert"}
        </span>
      ) : null}
    </section>
  );
}

function DraftPage(props: PageCommon & {
  draft: Draft; questions: ExamQuestion[]; onChange: (d: Draft) => void; onDelete: () => void;
}) {
  const { draft, questions, onChange, allTopics, topics, blocks, onBlocks, setId } = props;
  const [confirm, setConfirm] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const resolveImage = useCallback((name: string) => examsetsApi.img(setId, name), [setId]);
  // images on a draft are stored with the question it belongs to; an unlinked draft takes images only by pasting into text
  const uploadImage = useCallback(async (f: File) => {
    const n = draft.question ?? questions[0]?.n;
    if (!n) throw new Error("Lav en opgave først – billeder gemmes sammen med en opgave.");
    const updated = await examsetsApi.addImage(setId, n, f);
    return updated.images![updated.images!.length - 1];
  }, [setId, draft.question, questions]);
  usePagePaste(props.apiRef, uploadImage, setImgError);

  return (
    <div className="qview">
      <div className="page-scroll">
        <article className="page" aria-label={draft.title || "Kladde"}>
          <header className="page-head">
            <span className="page-kicker">Kladde</span>
            <label className="sr-only" htmlFor={`title-${draft.id}`}>Titel</label>
            <input id={`title-${draft.id}`} className="page-title" value={draft.title} placeholder="Uden titel"
              onChange={(e) => onChange({ ...draft, title: e.target.value })} />
            <QuestionPicker questions={questions} label="Knyt til opgave" current={draft.question ?? null}
              onPick={(n) => onChange({ ...draft, question: n })} />
            <PageMenu items={[{ label: "Slet kladde …", onClick: () => setConfirm(true), danger: true }]} />
          </header>
          {confirm ? (
            <div className="page-confirm" role="alert">
              <span className="small">Slet kladden „{draft.title || "Kladde"}“ og alt på den?</span>
              <button type="button" className="btn btn--small" onClick={() => setConfirm(false)} autoFocus>Annullér</button>
              <button type="button" className="btn btn--small btn--danger" onClick={props.onDelete}>Slet kladde</button>
            </div>
          ) : null}
          <PageEditor blocks={blocks} onChange={onBlocks} pageLabel={draft.title || "kladden"}
            topics={topics.length ? topics : allTopics} resolveImage={resolveImage} onImage={uploadImage}
            apiRef={props.apiRef} onFormula={props.onFormula} onOpenInPanel={props.onOpenInPanel}
            placeholder="Skriv noter og udregninger … Tryk / for at indsætte et værktøj" />
          {imgError ? <p className="cut-pop-error" role="alert">{imgError}</p> : null}
        </article>
      </div>
    </div>
  );
}

function EmptyEditor({ hasPdf, onPdf, onNew }: { hasPdf: boolean; onPdf: () => void; onNew: () => void }) {
  return (
    <div className="center-card-wrap">
      <div className="editor-empty">
        <p>Ingen side er åben.</p>
        <button type="button" className="btn btn--primary" onClick={onNew}><PlusIcon />Ny side</button>
        {hasPdf ? <button type="button" className="btn" onClick={onPdf}><PdfIcon />Åbn PDF'en</button> : null}
        <ul>
          <li><kbd>Alt+N</kbd> ny side · <kbd>Alt+Shift+N</kbd> ny kladde</li>
          <li><kbd>/</kbd> indsæt et værktøj i siden</li>
          {hasPdf ? <li><kbd>K</kbd> klip en opgave ud (i PDF'en)</li> : null}
        </ul>
      </div>
    </div>
  );
}

/** A small menu to pick a question (or none). */
function QuestionPicker({ questions, label, onPick, current }: {
  questions: ExamQuestion[]; label: string; onPick: (n: number | null) => void; current?: number | null;
}) {
  return (
    <select className="q-picker" aria-label={label} value={current ?? ""}
      onChange={(e) => onPick(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">{current === undefined ? label : "Ikke knyttet til en opgave"}</option>
      {questions.map((q) => <option key={q.n} value={q.n}>Opgave {q.n}{q.title ? ` – ${q.title}` : ""}</option>)}
    </select>
  );
}
/** The topics a question belongs to, as chips, plus a fuzzy picker to add one. */
function TopicChips({ all, picked, onChange }: {
  all: Topic[]; picked: Topic[]; onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hi, setHi] = useState(0);
  const ids = picked.map((t) => t.id);
  const options = useMemo(() => {
    const rest = all.filter((t) => !ids.includes(t.id));
    const qq = query.trim().toLowerCase();
    return qq ? rest.filter((t) => `${t.title} ${t.summary ?? ""}`.toLowerCase().includes(qq)) : rest;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, ids.join(), query]);
  const add = (t: Topic) => { onChange([...ids, t.id]); setOpen(false); setQuery(""); };
  const close = () => { setOpen(false); setQuery(""); };

  return (
    <div className="topic-chips" aria-label="Emner">
      {picked.map((t) => (
        <span key={t.id} className="topic-chip">
          {t.title}
          <button type="button" className="topic-chip-x" aria-label={`Fjern emnet ${t.title}`}
            onClick={() => onChange(ids.filter((x) => x !== t.id))}><CloseIcon /></button>
        </span>
      ))}
      {open ? (
        <div className="topic-pick">
          <input autoFocus aria-label="Søg emne" placeholder="Søg emne …" value={query}
            onChange={(e) => { setQuery(e.target.value); setHi(0); }}
            onBlur={() => setTimeout(close, 120)}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); close(); }
              else if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, options.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); if (options[hi]) add(options[hi]); }
            }} />
          <ul className="topic-pick-list" role="listbox" aria-label="Emner">
            {options.length ? options.map((t, i) => (
              <li key={t.id} role="option" aria-selected={i === hi} className={i === hi ? "is-hi" : ""}
                onMouseDown={(e) => { e.preventDefault(); add(t); }} onMouseMove={(e) => { if (e.movementX || e.movementY) setHi(i); }}>
                {t.title}
              </li>
            )) : <li className="muted small">{all.length === ids.length ? "Alle emner er tilføjet." : "Intet emne passer."}</li>}
          </ul>
        </div>
      ) : (
        <button type="button" className="link-btn topic-add" onClick={() => setOpen(true)}>+ Tilføj emne</button>
      )}
    </div>
  );
}// ------------------------------------------------------------------------------- icons

function DocIcon({ draft = false }: { draft?: boolean }) {
  return draft ? (
    <svg className="node-icon node-icon--draft" viewBox="0 0 16 16" aria-hidden>
      <path d="M4 1.5h5.5l3 3v10H4z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M6 8h4.5M6 10.5h4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  ) : (
    <ExerciseIcon />
  );
}

function PdfIcon() {
  return (
    <svg className="node-icon node-icon--pdf" viewBox="0 0 16 16" aria-hidden>
      <path d="M3.5 1.5h6l3 3v10h-9z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M5.5 9h5M5.5 11.5h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function ScissorsIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden>
      <circle cx="4.5" cy="11.5" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="11.5" cy="11.5" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M6 10l6.5-8M10 10L3.5 2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg className="tab-x" viewBox="0 0 16 16" aria-hidden>
      <path d="M5 5l6 6M11 5l-6 6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden>
      <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg className="icon icon--error" viewBox="0 0 16 16" width="22" height="22" aria-hidden>
      <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 5v3.5M8 10.8v.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

function SearchIcon() {
  return <Svg><circle cx="7" cy="7" r="4" /><path d="M10 10l3 3" /></Svg>;
}

function SaveIcon() {
  return <Svg><path d="M3 3h8l2 2v8H3z" /><path d="M5.5 3v3h4V3M5.5 13V9.5h5V13" /></Svg>;
}

/** A panel toggle: a window with its left or right part marked. */
function PanelIcon({ side }: { side: "left" | "right" }) {
  return <Svg><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d={side === "left" ? "M6 3v10" : "M10 3v10"} /></Svg>;
}
