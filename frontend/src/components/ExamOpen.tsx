import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ExamSetSummary, examsetsApi } from "../api";
import { useApi } from "../useApi";

type Opener = { pick: () => void; open: (file: File) => void };
const OpenerContext = createContext<Opener>({ pick: () => {}, open: () => {} });

/** "Åbn eksamenssæt …" from anywhere: a hidden file field, the upload, and the drop zone over the editor. */
export function ExamOpenerProvider({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);

  const open = useCallback(
    (file: File) => {
      if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
        nav("/saet/fejl", { state: { error: "Filen er ikke en PDF.", filename: file.name } });
        return;
      }
      examsetsApi
        .open(file)
        .then(({ id }) => nav(`/saet/${id}`))
        .catch((e: Error) => nav("/saet/fejl", { state: { error: e.message, filename: file.name } }));
    },
    [nav],
  );
  const pick = useCallback(() => input.current?.click(), []);

  return (
    <OpenerContext.Provider value={{ pick, open }}>
      {children}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        aria-hidden
        tabIndex={-1}
        data-testid="exam-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) open(f);
        }}
      />
    </OpenerContext.Provider>
  );
}

export function useExamOpener(): Opener {
  return useContext(OpenerContext);
}

/** Drag a PDF over the window: a drop zone covers the editor area. */
export function DropZone() {
  const { open } = useExamOpener();
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  useEffect(() => {
    // only files that are not images: an image dropped on a page is a screenshot for that page
    const hasFiles = (e: DragEvent) => {
      const items = [...(e.dataTransfer?.items ?? [])].filter((i) => i.kind === "file");
      return items.length > 0 && !items.every((i) => i.type.startsWith("image/"));
    };
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current += 1;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setOver(false);
    };
    const overFn = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) open(f);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        depth.current = 0;
        setOver(false);
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overFn);
    window.addEventListener("drop", drop);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overFn);
      window.removeEventListener("drop", drop);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (!over) return null;
  return (
    <div className="dropzone" role="status">
      <div className="dropzone-inner">
        <span className="dropzone-icon" aria-hidden><UploadIcon /></span>
        <p className="dropzone-title">Slip PDF'en for at åbne den</p>
        <p className="dropzone-note"><LockIcon />Gemmes kun på denne computer</p>
        <p className="dropzone-hint"><kbd>Esc</kbd> annullerer</p>
      </div>
    </div>
  );
}

/** Recently opened sets, newest first. `compact` is the version for the left tool window. */
export function RecentSets({ compact = false }: { compact?: boolean }) {
  const [sets, error] = useApi(examsetsApi.list, []);
  if (error) return <p className="recent-empty">Kunne ikke hente eksamenssæt: {error}</p>;
  if (!sets) return null;
  if (!sets.length) return compact ? null : <p className="recent-empty">Ingen eksamenssæt åbnet endnu.</p>;
  return (
    <ul className={`recent-list${compact ? " recent-list--compact" : ""}`} aria-label="Tidligere åbnede eksamenssæt">
      {sets.map((s) => <RecentRow key={s.id} set={s} compact={compact} />)}
    </ul>
  );
}

function RecentRow({ set: s, compact }: { set: ExamSetSummary; compact: boolean }) {
  const pct = s.n_questions ? Math.round((100 * s.n_answered) / s.n_questions) : 0;
  return (
    <li>
      <Link to={`/saet/${s.id}`} className="recent-row">
        <span className="project-icon project-icon--set" aria-hidden>{setInitials(s.title)}</span>
        <span className="recent-text">
          <span className="recent-name">{s.title}</span>
          {!compact ? <span className="recent-file">{s.filename}</span> : null}
        </span>
        <span className="recent-progress">
          <span>
            {s.n_questions} {s.n_questions === 1 ? "opgave" : "opgaver"} · {s.n_answered} besvaret
            {s.n_checked ? ` · ${s.n_right}/${s.n_checked} rigtige` : ""}
          </span>
          <span className="meter" aria-hidden><span style={{ width: `${pct}%` }} /></span>
        </span>
      </Link>
    </li>
  );
}

/** "December 2025" → "D25", other names → first two letters. */
export function setInitials(title: string): string {
  const m = title.match(/^(\p{L})\p{L}*\s+\d{2}(\d{2})$/u);
  return m ? `${m[1].toUpperCase()}${m[2]}` : title.slice(0, 2).toUpperCase();
}

/** An exam on paper: no PDF – one page per question that the student writes themselves. */
export function NewPaperButton() {
  const nav = useNavigate();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="btn" onClick={() =>
        examsetsApi.blank().then(({ id }) => nav(`/saet/${id}`)).catch((e: Error) => setError(e.message))}>
        <PaperIcon />Ny eksamen på papir
      </button>
      {error ? <span className="cut-pop-error" role="alert">{error}</span> : null}
    </>
  );
}

function PaperIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden>
      <path d="M4 1.5h5.5l3 3v10H4z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M8.2 7.5v4M6.2 9.5h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function OpenExamButton({ primary = true }: { primary?: boolean }) {
  const { pick } = useExamOpener();
  return (
    <button type="button" className={`btn${primary ? " btn--primary" : ""}`} onClick={pick}>
      <FolderIcon />Åbn eksamenssæt …
    </button>
  );
}

export function LockIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5.5 7V5a2.5 2.5 0 015 0v2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function FolderIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden>
      <path d="M2 4h4l1.5 1.5H14v7.5H2z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 16 16" width="28" height="28" aria-hidden>
      <path d="M8 10.5V2.5M5 5.5l3-3 3 3M2.5 10v3.5h11V10" fill="none" stroke="currentColor" strokeWidth="1.2"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
