"use client";

import { SmoothFill } from "../SmoothFill";
import { DateTimeField } from "@/components/ui/DateTimeField";
import { Typeahead } from "@/components/ui/Typeahead";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useFocusTrap } from "@/components/ui/useFocusTrap";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { diffLines } from "diff";
import { adminPublishingSlots, failureReason, uploadImage } from "../../lib/admin/client";
import { deleteMedia, formatBytes, IMAGE_ACCEPT, IMAGE_LIMITS_HINT, imageFileProblem, listMedia, type MediaAsset } from "../../lib/admin/media";
import type { RevisionDetail } from "../../lib/admin/types";
import { INSERT_COLUMNS, INSERT_ITEMS, matchSlash, type InsertItem } from "../../lib/editor/blocks";
import { publishChecklist, toFix } from "../../lib/editor/checks";
import { nextSlot, shortWhen, toLocalInput } from "../../lib/editor/publishing";
import { Popover } from "./Popover";
import { useNow } from "./WorkspaceChrome";
import type { EditorSession, Toast } from "./useEditorSession";

/** A centred dialog over a scrim; Escape and a click on the scrim close it. */
function Dialog({ title, aside, narrow, onClose, children, footer }: { title: ReactNode; aside?: ReactNode; narrow?: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(dialogRef);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    // Focus moves into the dialog and returns to what opened it, so keyboard users keep their place.
    const opener = document.activeElement as HTMLElement | null;
    const root = dialogRef.current;
    if (root && !root.contains(document.activeElement)) root.querySelector<HTMLElement>("input, textarea, button, [tabindex]")?.focus();
    return () => opener?.focus?.();
  }, []);
  return createPortal(
    <div className="ed-scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} className={`ed-dialog${narrow ? " narrow" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="mh">
          <b id={titleId}>{title}</b>
          {aside}
        </div>
        <div className="mb">{children}</div>
        {footer && <div className="mf">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className="k-switch" onClick={() => onChange(!on)}>
    <span className="k-track" />
    {label}
  </button>
);

/**
 * Publish: what's ready and what isn't, now or at a time (with the readers' best slot one
 * click away), and what happens alongside (EditorParts, "Publish"). Wikilinks with no page
 * get a draft stub first, so the published post has no broken links.
 */
export function PublishDialog({ session, initialMode, onClose }: { session: EditorSession; initialMode: "now" | "schedule"; onClose: () => void }) {
  const { fields, setField, checks, stats, rendered, persist, createStub, notify } = session;
  const [mode, setMode] = useState(initialMode);
  const [at, setAt] = useState(() => fields.scheduleAt || toLocalInput(new Date(Date.now() + 24 * 3600 * 1000)));
  const [slotNote, setSlotNote] = useState("✦ best slot for your readers");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = publishChecklist(checks, stats);
  const blocking = toFix(checks.filter((check) => !check.id.startsWith("link-")));
  const missing = [...new Set((rendered?.links ?? []).filter((link) => !link.resolved).map((link) => link.target))];
  const now = useNow(30_000);
  const past = mode === "schedule" && new Date(at).getTime() <= now;

  const bestSlot = async () => {
    try {
      const slot = nextSlot(await adminPublishingSlots(), new Date());
      if (slot) {
        setAt(slot);
        setSlotNote(`✦ ${shortWhen(slot)} is when most of your readers read`);
      } else {
        setSlotNote("Not enough reading data yet to pick a slot");
      }
    } catch {
      setSlotNote("Couldn't load reading times");
    }
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      for (const target of missing) await createStub(target);
    } catch {
      setError("Couldn't create the missing pages; nothing was published");
      setBusy(false);
      return;
    }
    const ok = await persist(mode === "now" ? { status: "published", scheduleAt: "" } : { status: "scheduled", scheduleAt: at });
    setBusy(false);
    if (!ok) {
      setError(session.save.kind === "failed" ? session.save.message : "Couldn't save; nothing was published");
      return;
    }
    notify(
      mode === "now"
        ? { icon: "↑", tone: "var(--grn)", text: `Published “${fields.title}”`, detail: missing.length ? `${missing.length} stub page${missing.length === 1 ? "" : "s"} created` : undefined }
        : { icon: "◷", tone: "var(--fnc)", text: `Scheduled for ${shortWhen(at)}`, detail: fields.title },
    );
    onClose();
  };

  return (
    <Dialog
      title={`Publish “${fields.title || "Untitled"}”`}
      aside={
        <span className={`k-pill c ${blocking ? "" : "st-pub"}`} style={{ marginLeft: "auto", "--c": blocking ? "var(--warn)" : "var(--grn)" } as CSSProperties}>
          {blocking ? `${blocking} to fix` : "ready"}
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button className="k-btn sm" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="k-btn go sm" type="button" disabled={busy || past || !fields.title.trim()} onClick={() => void confirm()}>
            {busy ? "Publishing…" : mode === "now" ? "Publish now" : `Schedule for ${shortWhen(at)}`}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 8 }}>
        {list.map((item) => (
          <span key={item.text} className="ck" style={{ "--c": item.ok ? "var(--grn)" : "var(--warn)" } as CSSProperties}>
            <i>{item.ok ? "✓" : "!"}</i>
            {item.text}
          </span>
        ))}
      </div>
      <div className="g2">
        <div className="k-fld">
          <span className="k-fld-l">When</span>
          <div className="k-seg" style={{ width: "100%" }}>
            <button type="button" className={mode === "now" ? "on" : ""} onClick={() => setMode("now")}>
              Now
            </button>
            <button type="button" className={mode === "schedule" ? "on" : ""} onClick={() => setMode("schedule")}>
              Schedule
            </button>
          </div>
          {mode === "schedule" && (
            <>
              <DateTimeField ariaLabel="Date" value={at} onChange={setAt} />
              <button type="button" className={`k-help${past ? " err" : ""}`} style={{ textAlign: "left", color: past ? undefined : "var(--vio)" }} onClick={() => void bestSlot()}>
                {past ? "That time has passed" : slotNote}
              </button>
            </>
          )}
        </div>
        <div className="k-fld">
          <span className="k-fld-l">Then</span>
          {fields.kind === "post" && <Switch on={fields.emailSubscribers} label="Email subscribers" onChange={(on) => setField("emailSubscribers", on)} />}
          <Switch on={fields.featured} label="Feature on home" onChange={(on) => setField("featured", on)} />
        </div>
      </div>
      {error && <p className="err">{error}</p>}
    </Dialog>
  );
}

/** Two versions side by side, lines removed on the left and added on the right, and Restore. */
export function CompareDialog({ session, revision, label, onClose }: { session: EditorSession; revision: RevisionDetail; label: string; onClose: () => void }) {
  const now = useMemo(() => session.markdown(), [session]);
  const parts = useMemo(() => diffLines(revision.body_markdown, now), [revision.body_markdown, now]);
  const left = parts.filter((part) => !part.added);
  const right = parts.filter((part) => !part.removed);
  const changed = parts.filter((part) => part.added || part.removed).reduce((sum, part) => sum + (part.count ?? 0), 0);
  const lines = (text: string) => text.replace(/\n$/, "").split("\n");

  const restore = () => {
    const { editor, renderer, setFields, layout, editMarkdown, dispatchSave } = session;
    setFields((fields) => ({ ...fields, title: revision.title, summary: revision.summary ?? "", coverImage: revision.cover_image }));
    if (layout.view === "markdown") editMarkdown(revision.body_markdown);
    else editor?.commands.setContent(renderer.parse(revision.body_markdown));
    dispatchSave({ type: "edited" });
    session.notify({ icon: "↺", tone: "var(--warn)", text: `Restored ${label}`, detail: "save to keep it" });
    onClose();
  };

  return (
    <Dialog
      title="Compare versions"
      onClose={onClose}
      footer={
        <>
          <button className="k-btn sm" type="button" onClick={onClose}>
            Close
          </button>
          <button className="k-btn go sm" type="button" onClick={restore}>
            Restore {label}
          </button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span className="k-selbtn" style={{ minWidth: 0 }}>
          {label} · {new Date(revision.created_at * 1000).toLocaleDateString()}
        </span>
        <span>→</span>
        <span className="k-selbtn" style={{ minWidth: 0 }}>
          now
        </span>
        <span className="cap" style={{ marginLeft: "auto" }}>
          {changed} line{changed === 1 ? "" : "s"} changed
        </span>
      </div>
      <div className="dside">
        <div>
          {left.flatMap((part, index) => lines(part.value).map((line, at) => <div key={`${index}-${at}`} className={part.removed ? "d" : ""}>{line || " "}</div>))}
        </div>
        <div>
          {right.flatMap((part, index) => lines(part.value).map((line, at) => <div key={`${index}-${at}`} className={part.added ? "a" : ""}>{line || " "}</div>))}
        </div>
      </div>
    </Dialog>
  );
}

const SHORTCUTS: [string, string[]][] = [
  ["Insert block", ["/"]],
  ["Toggle left / right panel", ["⌘B", "⌥⌘B"]],
  ["Zen", ["⌘."]],
  ["Typewriter mode", ["⌘K → typewriter"]],
  ["Visual / Markdown", ["⌘⇧M"]],
  ["Move block", ["⌥↑", "⌥↓"]],
  ["Duplicate block", ["⌘D"]],
  ["Accept AI suggestion", ["⌘↵"]],
  ["Accept ghost text", ["Tab"]],
  ["Next ghost suggestion", ["⌥]"]],
  ["Link", ["⌘K"]],
  ["Save", ["⌘S"]],
  ["Preview", ["⌘P"]],
  ["Publish", ["⌘⇧P"]],
  ["Shortcuts", ["⌘/"]],
];

/** ⌘/: every key the editor answers to (EditorParts, "Shortcuts · ⌘/"). */
export function ShortcutSheet({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Shortcuts" onClose={onClose}>
      <div className="kbs">
        {SHORTCUTS.map(([label, keys]) => (
          <div key={label}>
            <span>{label}</span>
            <span>
              {keys.map((key, index) => (
                <span key={key}>
                  {index > 0 && " "}
                  <kbd>{key}</kbd>
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

/**
 * Images: drop or pick a file to upload (with progress and alt text), or choose from the
 * library (EditorParts, "Image" and "Media library"). Inserting puts the image after the
 * cursor's block.
 */
export function MediaDialog({ session, initialMode, onClose }: { session: EditorSession; initialMode: "upload" | "library"; onClose: () => void }) {
  const { editor } = session;
  const [mode, setMode] = useState(initialMode);
  const [assets, setAssets] = useState<MediaAsset[] | null>(null);
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ name: string; size: number; fraction: number } | null>(null);
  const [alt, setAlt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClean, setConfirmClean] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelUpload = useRef<AbortController | null>(null);

  const refresh = () =>
    listMedia()
      .then(setAssets)
      .catch(() => setAssets([]));
  useEffect(() => {
    void refresh();
  }, []);

  const insert = (src: string) => {
    if (!editor) return;
    editor.chain().focus().insertContent({ type: "paragraph", content: [{ type: "image", attrs: { src, alt } }] }).run();
    onClose();
  };

  const upload = async (file: File) => {
    const problem = imageFileProblem(file);
    if (problem) return setError(problem);
    setError(null);
    setProgress({ name: file.name, size: file.size, fraction: 0 });
    const controller = new AbortController();
    cancelUpload.current = controller;
    try {
      const url = await uploadImage(file, (fraction) => setProgress({ name: file.name, size: file.size, fraction }), controller.signal);
      setPicked(url);
      await refresh();
    } catch (failure) {
      if (!controller.signal.aborted) setError(failureReason(failure, `Couldn't upload ${file.name}`));
    } finally {
      setProgress(null);
    }
  };

  const fileNames = useMemo(() => (assets ?? []).map((asset) => ({ value: asset.original_name })), [assets]);
  const unused = (assets ?? []).filter((asset) => asset.unused);
  const shown = (assets ?? []).filter((asset) => asset.original_name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <Dialog
      title="Image"
      aside={
        <div className="k-seg" style={{ marginLeft: "auto" }}>
          <button type="button" className={mode === "upload" ? "on" : ""} onClick={() => setMode("upload")}>
            Upload
          </button>
          <button type="button" className={mode === "library" ? "on" : ""} onClick={() => setMode("library")}>
            Library
          </button>
        </div>
      }
      onClose={onClose}
      footer={
        <>
          {mode === "library" && picked && (
            <button
              className="k-btn xs bad"
              type="button"
              style={{ marginRight: "auto" }}
              onClick={() => {
                if (!confirmDelete) return setConfirmDelete(true);
                void deleteMedia(picked)
                  .then(() => {
                    setPicked(null);
                    setConfirmDelete(false);
                    return refresh();
                  })
                  .catch(() => setError("Couldn't delete it"));
              }}
            >
              {confirmDelete ? "Delete for good?" : "Delete"}
            </button>
          )}
          {mode === "library" && !picked && unused.length > 0 && (
            <button
              className="k-btn xs bad"
              type="button"
              style={{ marginRight: "auto" }}
              onClick={() => {
                if (!confirmClean) return setConfirmClean(true);
                void Promise.all(unused.map((asset) => deleteMedia(asset.url)))
                  .catch(() => setError("Couldn't delete them all"))
                  .finally(() => {
                    setConfirmClean(false);
                    void refresh();
                  });
              }}
            >
              {confirmClean ? `Delete ${unused.length} for good?` : `Delete ${unused.length} unused`}
            </button>
          )}
          <button className="k-btn sm" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="k-btn go sm" type="button" disabled={!picked} onClick={() => picked && insert(picked)}>
            Insert
          </button>
        </>
      }
    >
      {mode === "upload" ? (
        <>
          {progress ? (
            <div className="ed-up" style={{ height: 90 }}>
              <span>
                Uploading {progress.name} · {Math.round(progress.fraction * 100)}%
              </span>
              <span className="ed-prog" role="progressbar" aria-label={`Uploading ${progress.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
                <SmoothFill percent={Math.round(progress.fraction * 100)} />
              </span>
              <button type="button" className="k-btn xs" onClick={() => cancelUpload.current?.abort()}>
                Cancel upload
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={`ed-up${dragging ? " drag" : ""}`}
              onClick={() => fileInput.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                const file = event.dataTransfer.files[0];
                if (file) void upload(file);
              }}
            >
              <svg viewBox="0 0 16 16" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
                <circle cx="6" cy="6.5" r="1.3" />
                <path d="m3 12 3.5-3.5 2.5 2.5 2-2 2.5 2.5" />
              </svg>
              <b>{dragging ? "Drop to upload" : picked ? "Uploaded · drop another to replace" : "Drop an image, or click to choose"}</b>
              <small>{IMAGE_LIMITS_HINT}</small>
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={IMAGE_ACCEPT}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
              event.target.value = "";
            }}
          />
          {picked && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picked} alt="" style={{ maxHeight: 180, objectFit: "contain", borderRadius: 8 }} />
          )}
        </>
      ) : (
        <>
          <Typeahead className="k-inp" placeholder={`Search ${assets?.length ?? 0} files…`} aria-label="Search media" value={filter} onChange={setFilter} items={fileNames} />
          {assets === null ? (
            <p className="cap">Loading…</p>
          ) : shown.length === 0 ? (
            <p className="cap">{assets.length ? "Nothing matches" : "No images uploaded yet"}</p>
          ) : (
            <div className="mlib">
              {shown.map((asset) => (
                <button
                  key={asset.url}
                  type="button"
                  className={picked === asset.url ? "on" : ""}
                  data-tip={`${asset.original_name} · ${formatBytes(asset.byte_size)}`}
                  onClick={() => {
                    setPicked(asset.url);
                    setConfirmDelete(false);
                  }}
                  onDoubleClick={() => insert(asset.url)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={asset.url} alt="" loading="lazy" />
                  <em>{asset.original_name}</em>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <div className="k-fld">
        <label htmlFor="ed-media-alt">Alt text</label>
        <textarea id="ed-media-alt" className="k-inp" style={{ minHeight: 64 }} placeholder="What the image shows, for someone who can't see it" value={alt} onChange={(event) => setAlt(event.target.value)} />
      </div>
      {error && <p className="err">{error}</p>}
    </Dialog>
  );
}

/** Every template, in the board's five columns, searchable (EditorParts, "Insert"). */
export function InsertMenu({ anchor, onInsert, onDescribe, onClose }: { anchor: HTMLElement; onInsert: (item: InsertItem) => void; onDescribe: (description: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    if (!query.trim()) return new Set(INSERT_ITEMS.map((item) => item.id));
    const { best, also } = matchSlash(query, INSERT_ITEMS);
    return new Set([...best.filter((match) => match.mark || best.length === 1), ...also].map((match) => match.item.id));
  }, [query]);
  return (
    <Popover anchor={anchor} onClose={onClose} className="ed-insert">
      <div className="q">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <input autoFocus placeholder="Search blocks…" aria-label="Search blocks" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button
          type="button"
          className="chip sm"
          style={{ marginLeft: "auto", color: "var(--vio)" }}
          disabled={!query.trim()}
          data-tip="Type what you want, then let the AI write the block"
          onClick={() => onDescribe(query.trim())}
        >
          ✦ describe it instead
        </button>
      </div>
      <div className="ins">
        {INSERT_COLUMNS.map((groups) => (
          <div key={groups.join()}>
            {groups.map((group, index) => (
              <div key={group}>
                <div className="gh" style={index ? { marginTop: 10 } : undefined}>
                  {group}
                </div>
                {INSERT_ITEMS.filter((item) => item.group === group && shown.has(item.id)).map((item) => (
                  <button key={item.id} type="button" style={item.tone ? ({ "--c": item.tone } as CSSProperties) : undefined} onClick={() => onInsert(item)}>
                    <i>{item.icon}</i>
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </Popover>
  );
}

/** The `+` tab: a blank post, the next part of a series, a write-up template, or a draft from notes. */
export function NewDocumentMenu({ session, anchor, onClose, onFromNotes }: { session: EditorSession; anchor: HTMLElement; onClose: () => void; onFromNotes: () => void }) {
  const { series } = session;
  const growing = series.filter((s) => s.status === "in_progress").slice(0, 3);
  return (
    <Popover anchor={anchor} onClose={onClose} className="ed-list" align="start">
      <div style={{ display: "grid", gap: 8, padding: 6, width: 280 }}>
        <a className="ly-it" href="/admin/new" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <div className="ly-itt">
            <h5>Blank post</h5>
            <span>N</span>
          </div>
        </a>
        {growing.map((s) => (
          <a key={s.slug} className="ly-it" href={`/admin/new?series=${encodeURIComponent(s.slug)}`} style={{ "--c": "var(--vio)" } as CSSProperties}>
            <div className="ly-itt">
              <h5>Next part of {s.name}</h5>
              <span>part {s.parts.length + 1}</span>
            </div>
          </a>
        ))}
        <a className="ly-it" href="/admin/new?template=bug-bounty" style={{ "--c": "var(--bad)" } as CSSProperties}>
          <div className="ly-itt">
            <h5>Bug-bounty write-up</h5>
            <span>template</span>
          </div>
        </a>
        <button className="ly-it" type="button" style={{ "--c": "var(--vio)" } as CSSProperties} onClick={onFromNotes}>
          <div className="ly-itt">
            <h5>✦ From an outline or notes</h5>
            <span>AI</span>
          </div>
        </button>
      </div>
    </Popover>
  );
}

/** Notes in, a first draft out: the draft replaces the body of a new document. */
export function FromNotesDialog({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const write = async () => {
    setBusy(true);
    try {
      const draft = await session.ask(
        "Turn these notes into a first draft of a technical blog post in genuine.dev Markdown: an opening paragraph, ## sections, code fences where the notes have code. Keep the author's claims; don't invent facts. Answer with the Markdown only, no title.",
        notes,
      );
      sessionStorage.setItem("editor-draft-from-notes", draft);
      router.push("/admin/new?from=notes");
    } catch (error) {
      session.aiFailed(error);
      setBusy(false);
    }
  };
  return (
    <Dialog
      title="✦ From an outline or notes"
      narrow
      onClose={onClose}
      footer={
        <>
          <button className="k-btn sm" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="k-btn go sm" type="button" disabled={busy || !notes.trim() || !session.aiModel} onClick={() => void write()}>
            {busy ? "Writing…" : "Write the draft"}
          </button>
        </>
      }
    >
      <textarea className="k-inp" style={{ minHeight: 220, padding: 12 }} placeholder="Paste an outline, bullet notes, or a rough brain dump…" value={notes} onChange={(event) => setNotes(event.target.value)} />
      {!session.aiModel && <p className="err">No AI provider is set up. Add one in Settings → AI.</p>}
    </Dialog>
  );
}

/** The corner notices (EditorParts, "Toasts"). */
export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="ed-toasts" role="status">
      {toasts.map((toast) => (
        <div key={toast.id} className="k-toast" style={{ "--c": toast.tone } as CSSProperties}>
          <span className="ic">{toast.icon}</span>
          <span>
            {toast.text}
            {toast.detail && <small>{toast.detail}</small>}
          </span>
          {toast.action && (
            <button
              className="act"
              type="button"
              onClick={() => {
                toast.action?.run();
                onDismiss(toast.id);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button className="x" type="button" aria-label="Dismiss" onClick={() => onDismiss(toast.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
