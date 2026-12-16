import {
  ClipboardEvent, DragEvent, KeyboardEvent, MutableRefObject, ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState,
} from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { Block, ConvState, SolverRow, SolverSession, Topic } from "../api";
import { ConvertIcon, ConverterForm, DEFAULT_CONV } from "./Converter";
import { TaskSolver } from "./TaskSolver";

// ------------------------------------------------------------------------------- blocks

export type ToolKind = "solver" | "formula" | "convert" | "image";

/** What the "/" menu and the toolbar's "Indsæt" offer. */
export const INSERT_ITEMS: { id: ToolKind; label: string; hint: string }[] = [
  { id: "solver", label: "Opgave-solver", hint: "Regn med sidens størrelser, gemmes på siden" },
  { id: "formula", label: "Formel", hint: "Vælg en formel i Formler til højre" },
  { id: "convert", label: "Konverter", hint: "Omregn enheder, gemmes på siden" },
  { id: "image", label: "Billede", hint: "Fra en fil – Ctrl+V virker også" },
];

let seq = 0;
export const newId = (prefix = "b") => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;
export const textBlock = (text = ""): Block => ({ id: newId(), kind: "text", text });
export const solverBlock = (session?: SolverSession): Block => ({
  id: newId(), kind: "solver", session: session ?? { rows: [], target: "" },
});
export const convertBlock = (conv?: ConvState): Block => ({ id: newId(), kind: "convert", conv: conv ?? DEFAULT_CONV });

/** Merge neighbouring text blocks, drop empty ones in the middle, and always end with a text block to type in. */
export function normalize(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (b.kind === "text" && prev?.kind === "text") {
      out[out.length - 1] = { ...prev, text: [prev.text.trimEnd(), b.text.trimStart()].filter(Boolean).join("\n\n") };
    } else out.push(b);
  }
  const kept = out.filter((b, i) => b.kind !== "text" || b.text.trim() || i === out.length - 1);
  if (kept[kept.length - 1]?.kind !== "text") kept.push(textBlock());
  return kept;
}

/** Markdown + $math$ as one plain line, for labels: "**fed** $K_R = 2{,}5$" → "fed K_R = 2,5". */
export const plainText = (md: string) =>
  md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\$+([^$]*)\$+/g, (_, m: string) => m.replace(/[{}\\]/g, ""))
    .replace(/[*`#>_]/g, "").replace(/\s+/g, " ").trim();

export const pageText = (blocks: Block[] | undefined) =>
  (blocks ?? []).map((b) => (b.kind === "text" ? b.text : "")).join("\n");
export const hasTools = (blocks: Block[] | undefined) => (blocks ?? []).some((b) => b.kind !== "text");

// ------------------------------------------------------------------------------- the editor

/** What the rest of the page (toolbar, tool windows) can do with the open page. */
export type PageApi = {
  insertText: (md: string) => void; // at the caret of the last text you were in (else at the end)
  insertBlock: (b: Block) => void; // splits that text at the caret
  insertTool: (kind: ToolKind) => void;
  canInsert: boolean;
};

type Cursor = { id: string; at: number };
type Menu = { id: string; slashAt: number; query: string; hi: number } | null;

/**
 * One page as an empty writing field: text blocks (markdown with $math$) with tools in between.
 * Type "/" at the start of a line (or after a space) for a menu of tools to insert.
 */
export function PageEditor({ blocks, onChange, pageLabel, topics, resolveImage, onImage, apiRef, onFormula, onOpenInPanel, placeholder, prefill }: {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  pageLabel: string; // "Opgave 7": tools say they are saved there
  topics: Topic[]; // the solver works over these
  resolveImage: (name: string) => string;
  onImage?: (f: File) => Promise<string>;
  apiRef: MutableRefObject<PageApi | null>;
  onFormula: () => void; // "Formel" in the menu: open the formula tool window
  onOpenInPanel: (b: Block) => void;
  placeholder: string;
  prefill?: SolverRow[]; // values typed in the page's pinned formulas: a new solver starts with them
}) {
  const cursor = useRef<Cursor | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [focusReq, setFocusReq] = useState<Cursor | null>(null);
  const [focusEmbed, setFocusEmbed] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [imgError, setImgError] = useState<string | null>(null);
  const latest = useRef(blocks);
  latest.current = blocks;

  // the empty line at the end of the page: it becomes a real block (same id) once you type
  const tailId = useRef(newId());
  if (blocks.some((b) => b.id === tailId.current)) tailId.current = newId();

  /** Where an insert goes: the caret in the last text you were in, else the end of the page. */
  const where = (): Cursor | null => {
    const c = cursor.current;
    if (c && latest.current.some((b) => b.id === c.id && b.kind === "text")) return c;
    const last = latest.current[latest.current.length - 1];
    return last?.kind === "text" ? { id: last.id, at: last.text.length } : null;
  };

  const setText = useCallback((id: string, text: string) => {
    if (!latest.current.some((b) => b.id === id)) {
      latest.current = [...latest.current, { id, kind: "text", text }]; // typing in the empty line at the end
    } else latest.current = latest.current.map((b) => (b.id === id && b.kind === "text" ? { ...b, text } : b));
    onChange(latest.current);
  }, [onChange]);

  const insertText = useCallback((md: string) => {
    const c = where() ?? { id: tailId.current, at: 0 };
    const b = (latest.current.find((x) => x.id === c.id) ?? { id: c.id, kind: "text", text: "" }) as Extract<Block, { kind: "text" }>;
    const pre = c.at > 0 && !/\s$/.test(b.text.slice(0, c.at)) ? " " : "";
    const next = b.text.slice(0, c.at) + pre + md + b.text.slice(c.at);
    const at = c.at + pre.length + md.length;
    cursor.current = { id: c.id, at };
    setText(c.id, next);
    setFocusReq({ id: c.id, at });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setText]);

  const insertBlock = useCallback((nb: Block) => {
    const c = where();
    const list = latest.current;
    if (!c) {
      onChange(normalize([...list, nb]));
      if (nb.kind !== "text") setFocusEmbed(nb.id);
      return;
    }
    const i = list.findIndex((x) => x.id === c.id);
    const b = list[i] as Extract<Block, { kind: "text" }>;
    const before = { ...b, text: b.text.slice(0, c.at).trimEnd() };
    const after = textBlock(b.text.slice(c.at).trimStart());
    cursor.current = { id: after.id, at: 0 };
    onChange(normalize([...list.slice(0, i), before, nb, after, ...list.slice(i + 1)]));
    if (nb.kind !== "text") setFocusEmbed(nb.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange]);

  const insertTool = useCallback((kind: ToolKind) => {
    if (kind === "solver") insertBlock(solverBlock({ rows: prefill ?? [], target: "" }));
    else if (kind === "convert") insertBlock(convertBlock());
    else if (kind === "formula") onFormula();
    else fileRef.current?.click();
  }, [insertBlock, onFormula, prefill]);

  useEffect(() => {
    apiRef.current = { insertText, insertBlock, insertTool, canInsert: true };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, insertText, insertBlock, insertTool]);

  // the menu chose a tool: remove the "/query" that opened it, then insert at that spot
  const pick = (kind: ToolKind) => {
    if (menu) {
      const b = latest.current.find((x) => x.id === menu.id) as Extract<Block, { kind: "text" }> | undefined;
      if (b) {
        const end = menu.slashAt + 1 + menu.query.length;
        const text = b.text.slice(0, menu.slashAt) + b.text.slice(end);
        cursor.current = { id: b.id, at: menu.slashAt };
        latest.current = latest.current.map((x) => (x.id === b.id ? { ...b, text } : x));
        onChange(latest.current);
      }
      setMenu(null);
    }
    insertTool(kind);
  };

  const removeBlock = (id: string) => onChange(normalize(latest.current.filter((b) => b.id !== id)));

  const uploadFiles = async (files: File[]) => {
    if (!onImage) return;
    setImgError(null);
    for (const f of files) {
      try {
        insertText(`![](${await onImage(f)})\n`);
      } catch (e) {
        setImgError((e as Error).message);
      }
    }
  };

  const edit = (id: string, on: boolean) => setEditing((cur) => (on ? id : cur === id ? null : cur));
  // always an empty line at the end to keep writing in: after a tool, and after text that has content
  const last = blocks[blocks.length - 1];
  const shown = last?.kind === "text" && !last.text.trim()
    ? blocks : [...blocks, { id: tailId.current, kind: "text" as const, text: "" }];
  const firstText = shown.find((b) => b.kind === "text");

  return (
    <div className="page-blocks">
      {shown.map((b) =>
        b.kind === "text" ? (
          <TextBlock key={b.id} block={b} editing={editing === b.id || !b.text.trim()}
            placeholder={b.id === firstText?.id && shown.length === 1 ? placeholder : "Skriv videre … eller tryk / for at indsætte et værktøj"}
            onEdit={(on) => edit(b.id, on)}
            onText={(t) => setText(b.id, t)} onCaret={(at) => { cursor.current = { id: b.id, at }; }}
            menu={menu?.id === b.id ? menu : null} setMenu={setMenu} onPick={pick}
            focusAt={focusReq?.id === b.id ? focusReq.at : null} onFocused={() => setFocusReq(null)}
            resolveImage={resolveImage} onFiles={onImage ? uploadFiles : undefined} />
        ) : (
          <EmbedBlock key={b.id} block={b} pageLabel={pageLabel} onRemove={() => removeBlock(b.id)}
            focus={focusEmbed === b.id} onFocused={() => setFocusEmbed(null)}
            onOpenInPanel={() => onOpenInPanel(b)}>
            {b.kind === "solver" && !topics.length ? (
              <p className="muted small">Henter emnerne …</p>
            ) : b.kind === "solver" ? (
              <TaskSolver key={`${b.id}-${topics.map((t) => t.id).join("+")}`} topic={topics} session={b.session}
                onSession={(s) => onChange(latest.current.map((x) => (x.id === b.id ? { ...x, session: s } as Block : x)))} />
            ) : b.kind === "convert" ? (
              <ConverterForm idPrefix={b.id} value={b.conv}
                onChange={(conv) => onChange(latest.current.map((x) => (x.id === b.id ? { ...x, conv } as Block : x)))} />
            ) : null}
          </EmbedBlock>
        ),
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden data-testid="page-image"
        onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; void uploadFiles(f); }} />
      {imgError ? <p className="cut-pop-error" role="alert">{imgError}</p> : null}
    </div>
  );
}

// ------------------------------------------------------------------------------- a text block

function TextBlock({ block, editing, placeholder, onEdit, onText, onCaret, menu, setMenu, onPick, focusAt, onFocused, resolveImage, onFiles }: {
  block: Extract<Block, { kind: "text" }>; editing: boolean; placeholder: string;
  onEdit: (on: boolean) => void; onText: (t: string) => void; onCaret: (at: number) => void;
  menu: Menu; setMenu: (m: Menu) => void; onPick: (k: ToolKind) => void;
  focusAt: number | null; onFocused: () => void;
  resolveImage: (name: string) => string; onFiles?: (f: File[]) => Promise<void>;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const value = block.text;
  const wantFocus = useRef(false);
  const startEdit = () => {
    wantFocus.current = true;
    onEdit(true);
  };
  // clicked or Enter on the formatted text: go on writing at its end
  useEffect(() => {
    if (!editing || !wantFocus.current || !ta.current) return;
    wantFocus.current = false;
    const end = ta.current.value.length;
    ta.current.setSelectionRange(end, end);
    ta.current.focus();
  }, [editing]);

  // grow with the content
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value, editing]);

  // someone inserted text here (a formula, an image): show the caret after it
  useEffect(() => {
    if (focusAt === null) return;
    if (!editing) onEdit(true);
    const el = ta.current;
    if (el) {
      // the caret first: focusing reports the caret, and it must report this one, not the start
      el.setSelectionRange(focusAt, focusAt);
      el.focus();
      onCaret(focusAt);
      onFocused();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusAt, editing]);

  const items = menu ? INSERT_ITEMS.filter((i) => i.label.toLowerCase().startsWith(menu.query.toLowerCase())
    || i.label.toLowerCase().includes(menu.query.toLowerCase())) : [];

  /** "/" at the start of a line or after a space opens the menu; typing filters it. */
  const checkSlash = (el: HTMLTextAreaElement) => {
    const at = el.selectionStart;
    onCaret(at);
    const m = el.value.slice(0, at).match(/(^|\s)\/([^\s/]{0,20})$/u);
    if (m && el.selectionStart === el.selectionEnd) {
      const slashAt = at - m[2].length - 1;
      setMenu({ id: block.id, slashAt, query: m[2], hi: menu && menu.slashAt === slashAt ? Math.min(menu.hi, 3) : 0 });
    } else if (menu) setMenu(null);
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menu && items.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        setMenu({ ...menu, hi: (menu.hi + d + items.length) % items.length });
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        onPick(items[Math.min(menu.hi, items.length - 1)].id);
        return;
      }
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (menu) {
        setMenu(null);
        return;
      }
      if (value.trim()) {
        onEdit(false);
        requestAnimationFrame(() => view.current?.focus());
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      const el = e.currentTarget;
      const { selectionStart: a, selectionEnd: z } = el;
      const sel = value.slice(a, z) || "fed";
      onText(value.slice(0, a) + `**${sel}**` + value.slice(z));
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2 + sel.length));
    }
  };

  const images = (list: FileList | null | undefined) => [...(list ?? [])].filter((f) => f.type.startsWith("image/"));
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const f = images(e.clipboardData?.files);
    if (!f.length || !onFiles) return;
    e.preventDefault();
    e.stopPropagation();
    onCaret(e.currentTarget.selectionStart);
    void onFiles(f);
  };
  const onDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    const f = images(e.dataTransfer?.files);
    if (!f.length || !onFiles) return;
    e.preventDefault();
    e.stopPropagation();
    void onFiles(f);
  };

  // where the menu goes: under the caret's line (an estimate from the line count)
  const menuTop = (() => {
    if (!menu || !ta.current) return 0;
    const lines = value.slice(0, menu.slashAt).split("\n").length;
    const lh = parseFloat(getComputedStyle(ta.current).lineHeight) || 26;
    return Math.min(lines * lh + 6, ta.current.scrollHeight + 4);
  })();

  return (
    <div className={`tblock${editing ? " tblock--edit" : ""}`}>
      {editing ? (
        <textarea ref={ta} className="tblock-edit" value={value} spellCheck={false} placeholder={placeholder}
          aria-label="Sidens tekst" aria-autocomplete="list" aria-expanded={!!menu}
          onFocus={(e) => { onEdit(true); onCaret(e.currentTarget.selectionStart); }}
          onChange={(e) => { onText(e.target.value); checkSlash(e.target); }}
          onSelect={(e) => onCaret(e.currentTarget.selectionStart)}
          onClick={(e) => checkSlash(e.currentTarget)}
          onKeyDown={onKey} onPaste={onPaste} onDrop={onDrop}
          onDragOver={(e) => { if ([...e.dataTransfer.items].some((i) => i.kind === "file")) e.preventDefault(); }}
          onBlur={() => {
            setTimeout(() => setMenu(null), 150);
            if (value.trim()) onEdit(false);
          }} />
      ) : (
        <div ref={view} className="tblock-view" tabIndex={0} role="button" aria-label="Redigér tekst"
          title="Klik for at skrive · Esc viser resultatet"
          onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) startEdit(); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); startEdit(); } }}>
          <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]}
            components={{ img: ({ src, alt }) => <img src={resolveImage(String(src ?? ""))} alt={alt || "Billede"} /> }}>
            {value}
          </ReactMarkdown>
        </div>
      )}
      {menu && editing ? (
        <div className="slash-menu" role="listbox" aria-label="Indsæt i siden" style={{ top: menuTop }}
          onMouseDown={(e) => e.preventDefault()}>
          <div className="slash-menu-head">Indsæt i siden</div>
          {items.length ? items.map((it, i) => (
            <div key={it.id} role="option" aria-selected={i === menu.hi} className={`slash-item${i === menu.hi ? " is-hi" : ""}`}
              onMouseMove={(e) => { if (e.movementX || e.movementY) setMenu({ ...menu, hi: i }); }} onClick={() => onPick(it.id)}>
              <ToolIcon kind={it.id} />
              <span className="slash-item-text"><span>{it.label}</span><span className="muted small">{it.hint}</span></span>
            </div>
          )) : <div className="slash-empty muted small">Intet værktøj hedder „{menu.query}“.</div>}
        </div>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------------------- a tool on the page

function EmbedBlock({ block, pageLabel, onRemove, onOpenInPanel, focus, onFocused, children }: {
  block: Block; pageLabel: string; onRemove: () => void; onOpenInPanel: () => void;
  focus: boolean; onFocused: () => void; children: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  // just inserted: put the caret in its first field, so you can type the first quantity at once
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!focus || focusedOnce.current) return;
    const t = window.setTimeout(() => {
      focusedOnce.current = true; // only right after inserting, never again when rows are added
      const el = body.current;
      if (el && !el.contains(document.activeElement)) {
        (el.querySelector<HTMLElement>(".symbol-field input") ?? el.querySelector<HTMLElement>("input, select"))?.focus();
      }
      body.current?.scrollIntoView({ block: "nearest" });
      onFocused();
    }, 30);
    return () => window.clearTimeout(t);
  }, [focus, onFocused]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const name = block.kind === "solver" ? "Opgave-solver" : "Konverter";
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menuOpen]);

  return (
    <section className={`embed embed--${block.kind}`} aria-label={`${name} på ${pageLabel}`}>
      <div className="embed-head">
        <ToolIcon kind={block.kind === "solver" ? "solver" : "convert"} />
        <strong>{name}</strong>
        <span className="muted small">· gemmes på {pageLabel}</span>
        <span className="spacer" />
        {confirm ? (
          <>
            <span className="small">Fjern {name.toLowerCase()} fra siden?</span>
            <button type="button" className="btn btn--small" onClick={() => setConfirm(false)} autoFocus>Annullér</button>
            <button type="button" className="btn btn--small btn--danger" onClick={onRemove}>Fjern</button>
          </>
        ) : (
          <div className="embed-menu" ref={menuRef}>
            <button type="button" className="icon-btn" aria-label={`Flere handlinger for ${name}`} aria-haspopup="menu"
              aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}
              onKeyDown={(e) => { if (e.key === "Escape") setMenuOpen(false); }}>
              <MoreIcon />
            </button>
            {menuOpen ? (
              <div className="pop-menu" role="menu">
                <button type="button" role="menuitem" autoFocus onClick={() => { setMenuOpen(false); onOpenInPanel(); }}>
                  Åbn i panel
                </button>
                <button type="button" role="menuitem" className="danger" onClick={() => { setMenuOpen(false); setConfirm(true); }}>
                  Fjern …
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
      <div className="embed-body" ref={body}>{children}</div>
    </section>
  );
}

// ------------------------------------------------------------------------------- icons

export function ToolIcon({ kind }: { kind: ToolKind | "constants" | "search" }) {
  if (kind === "formula") return <span className="node-icon" aria-hidden>f</span>;
  if (kind === "convert") return <ConvertIcon />;
  const paths: Record<string, ReactNode> = {
    solver: (<><rect x="3" y="1.5" width="10" height="13" rx="1.5" /><path d="M5.5 4.5h5M5.5 8h.5M8 8h.5M10 8h.5M5.5 11h.5M8 11h.5M10 11h.5" /></>),
    image: (<><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M2.5 11l3.5-3.5 3 3 2-2 2.5 2.5" /><circle cx="10.5" cy="6" r="1" /></>),
    constants: (<><path d="M3 4.5h10M5.5 4.5v8M10 4.5v6.5c0 1 .5 1.5 1.5 1.5" /></>),
    search: (<><circle cx="7" cy="7" r="4" /><path d="M10 10l3 3" /></>),
  };
  return (
    <svg className="tool-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden>
      {paths[kind]}
    </svg>
  );
}

export function MoreIcon() {
  return (
    <svg className="tool-icon" viewBox="0 0 16 16" aria-hidden>
      <path d="M3.5 8h.1M8 8h.1M12.5 8h.1" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
