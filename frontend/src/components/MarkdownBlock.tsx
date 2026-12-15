import { ClipboardEvent, DragEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

/** Insert `text` into a textarea at its selection and return the new value + caret. */
function insertAt(el: HTMLTextAreaElement, before: string, after = "", fallback = "") {
  const { selectionStart: a, selectionEnd: b, value } = el;
  const sel = value.slice(a, b) || fallback;
  const next = value.slice(0, a) + before + sel + after + value.slice(b);
  return { next, caret: a + before.length + sel.length };
}

/**
 * A Markdown text with $math$, shown formatted. Click it (or focus it and press Enter) to edit;
 * Escape or clicking elsewhere shows it formatted again. Images are `![](name)`; pasting or
 * dropping an image while editing uploads it through `onImage` and inserts that reference.
 */
export function MarkdownBlock({ label, value, onChange, placeholder, resolveImage, onImage }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  resolveImage: (name: string) => string;
  onImage?: (f: File) => Promise<string>;
}) {
  const [editingState, setEditing] = useState(false);
  // an empty block is just a text field: there is nothing to show formatted
  const editing = editingState || !value.trim();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // grow with the content; put the caret at the end when editing starts
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
    if (caret.current !== null) {
      el.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  }, [value, editing]);
  useEffect(() => {
    // only when the user switched to editing (click / Enter), never on mount, and not when already in the field
    if (editingState && ta.current && document.activeElement !== ta.current) {
      ta.current.focus();
      const end = ta.current.value.length;
      ta.current.setSelectionRange(end, end);
    }
  }, [editingState]);

  const set = (next: string, at: number) => {
    caret.current = at;
    onChange(next);
  };
  const wrap = (before: string, after: string, fallback: string) => {
    const el = ta.current;
    if (!el) return;
    const { next, caret: c } = insertAt(el, before, after, fallback);
    set(next, c + after.length);
  };
  const list = () => {
    const el = ta.current;
    if (!el) return;
    const start = el.value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    set(el.value.slice(0, start) + "- " + el.value.slice(start), el.selectionStart + 2);
  };

  const uploadAll = async (files: File[]) => {
    if (!onImage) return;
    setError(null);
    setBusy(true);
    try {
      for (const f of files) {
        const name = await onImage(f);
        const el = ta.current;
        const md = `![](${name})`;
        if (el) {
          const a = el.selectionStart;
          const cur = el.value;
          const pre = a > 0 && cur[a - 1] !== "\n" ? "\n" : "";
          const next = cur.slice(0, a) + pre + md + "\n" + cur.slice(el.selectionEnd);
          set(next, a + pre.length + md.length + 1);
        } else {
          onChange(`${value}${value ? "\n\n" : ""}${md}`);
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const imagesOf = (list: FileList | null | undefined) => [...(list ?? [])].filter((f) => f.type.startsWith("image/"));

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = imagesOf(e.clipboardData?.files);
    if (!files.length || !onImage) return;
    e.preventDefault();
    e.stopPropagation();
    void uploadAll(files);
  };
  const onDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    const files = imagesOf(e.dataTransfer?.files);
    if (!files.length || !onImage) return;
    e.preventDefault();
    e.stopPropagation();
    void uploadAll(files);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setEditing(false);
      requestAnimationFrame(() => viewRef.current?.focus());
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrap("**", "**", "fed");
    }
  };

  const keep = (e: React.MouseEvent) => e.preventDefault(); // toolbar buttons must not take focus from the text

  return (
    <section className={`md-block${editing ? " md-block--editing" : ""}`} aria-label={label}>
      <div className="md-head">
        <h2 className="md-label">{label}</h2>
        {editing ? (
          <div className="md-toolbar" role="toolbar" aria-label={`Formatér ${label}`}>
            <button type="button" className="btn btn--small" onMouseDown={keep} onClick={() => wrap("**", "**", "fed")} title="Ctrl+B"><strong>F</strong>ed</button>
            <button type="button" className="btn btn--small" onMouseDown={keep} onClick={list}>Liste</button>
            <button type="button" className="btn btn--small" onMouseDown={keep} onClick={() => wrap("$", "$", "x")}>Formel</button>
            {onImage ? (
              <button type="button" className="btn btn--small" onMouseDown={keep} onClick={() => fileRef.current?.click()} disabled={busy}>
                Billede …
              </button>
            ) : null}
            <input ref={fileRef} type="file" accept="image/*" multiple hidden data-testid={`md-image-${label}`}
              onChange={(e) => { const f = imagesOf(e.target.files); e.target.value = ""; void uploadAll(f); }} />
          </div>
        ) : (
          <span className="muted small md-hint">Klik for at skrive · <kbd>Esc</kbd> viser resultatet</span>
        )}
      </div>
      {editing ? (
        <textarea ref={ta} className="md-edit" value={value} spellCheck={false} aria-label={label} placeholder={placeholder}
          onFocus={() => setEditing(true)} onChange={(e) => onChange(e.target.value)} onKeyDown={onKey} onPaste={onPaste} onDrop={onDrop}
          onDragOver={(e) => { if ([...e.dataTransfer.items].some((i) => i.kind === "file")) e.preventDefault(); }}
          onBlur={(e) => {
            // the hidden file input takes focus while its dialog is open; stay in edit mode for that
            if (busy || e.relatedTarget === fileRef.current) return;
            setEditing(false);
          }} />
      ) : (
        <div ref={viewRef} className={`md-view${value.trim() ? "" : " md-view--empty"}`} tabIndex={0} role="button"
          aria-label={`Redigér ${label}`}
          onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) setEditing(true); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setEditing(true); } }}>
          {value.trim() ? (
            <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]}
              components={{ img: ({ src, alt }) => <img src={resolveImage(String(src ?? ""))} alt={alt || "Billede"} /> }}>
              {value}
            </ReactMarkdown>
          ) : (
            <p className="md-placeholder">{placeholder}</p>
          )}
        </div>
      )}
      {busy ? <p className="muted small" aria-live="polite">Indsætter billede …</p> : null}
      {error ? <p className="cut-pop-error" role="alert">{error}</p> : null}
    </section>
  );
}
