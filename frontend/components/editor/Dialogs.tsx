"use client";

import { handDraft, HANDED_DRAFT_HREF } from "../../lib/editor/draftHandoff";
import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { SmoothFill } from "../SmoothFill";
import { Typeahead } from "@/components/ui/Typeahead";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useFocusTrap } from "@/components/ui/useFocusTrap";
import { useLayer } from "@/hooks/useLayer";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { diffLines } from "diff";
import { failureReason, uploadImage } from "../../lib/admin/client";
import { showTrashedToast } from "../../lib/admin/trash";
import { deleteMedia, formatBytes, IMAGE_ACCEPT, IMAGE_LIMITS_HINT, imageFileProblem, listMedia, type MediaAsset } from "../../lib/admin/media";
import type { RevisionDetail } from "../../lib/admin/types";
import { INSERT_COLUMNS, insertMatches, type InsertItem } from "../../lib/editor/blocks";
import { Marked } from "./CanvasMenus";
import { Popover } from "./Popover";
import type { EditorSession, Toast } from "./useEditorSession";
import { formatDay } from "../../lib/dates";
import { plural } from "../../lib/plural";
import { Working } from "../admin/assistant/Progress";

const FIRST_FIELD = 'input:not([type="file"], [readonly]), textarea';

/** A centred dialog over a scrim; Escape and a click on the scrim close it. */
export function Dialog({ title, aside, narrow, onClose, children, footer }: { title: ReactNode; aside?: ReactNode; narrow?: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(dialogRef);
  useLayer(true, onClose);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    // Focus moves into the dialog and returns to what opened it, so keyboard users keep their place. It goes to the
    // first field there is to fill in, else to the dialog itself: never to a button, which a stray Enter would press.
    const opener = document.activeElement as HTMLElement | null;
    const root = dialogRef.current;
    if (root && !root.contains(document.activeElement)) (root.querySelector<HTMLElement>(FIRST_FIELD) ?? root).focus();
    return () => opener?.focus?.();
  }, []);
  return createPortal(
    <div className="ed-scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} className={`ed-dialog${narrow ? " narrow" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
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

export const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className="k-switch" onClick={() => onChange(!on)}>
    <span className="k-track" />
    {label}
  </button>
);

/** Two versions side by side, lines removed on the left and added on the right, and Restore. */
export function CompareDialog({ session, revision, label, onClose }: { session: EditorSession; revision: RevisionDetail; label: string; onClose: () => void }) {
  const now = useMemo(() => session.markdown(), [session]);
  const parts = useMemo(() => diffLines(revision.body_markdown, now), [revision.body_markdown, now]);
  const left = parts.filter((part) => !part.added);
  const right = parts.filter((part) => !part.removed);
  const changed = parts.filter((part) => part.added || part.removed).reduce((sum, part) => sum + (part.count ?? 0), 0);
  const lines = (text: string) => text.replace(/\n$/, "").split("\n");

  const restore = () => {
    const { editor, readBody, setFields, layout, editMarkdown, dispatchSave, noteRestore } = session;
    setFields((fields) => ({ ...fields, title: revision.title, summary: revision.summary ?? "", coverImage: revision.cover_image }));
    if (layout.view === "markdown") editMarkdown(revision.body_markdown);
    else editor?.commands.setContent(readBody(revision.body_markdown));
    dispatchSave({ type: "edited" });
    noteRestore();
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
          {label} · {formatDay(revision.created_at * 1000, { local: true, year: "always" })}
        </span>
        <span>→</span>
        <span className="k-selbtn" style={{ minWidth: 0 }}>
          now
        </span>
        <span className="cap" style={{ marginLeft: "auto" }}>
          {plural(changed, "line")} changed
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
  ["Bold, italic, code, strikethrough", ["⌘B", "⌘I", "⌘E", "⌘⇧S"]],
  ["Tick a to-do", ["⌘↵"]],
  ["Select the block, then its neighbours", ["esc", "↑", "↓"]],
  ["Select more blocks", ["⇧↑", "⇧↓"]],
  ["Select the block's words, then the page", ["⌘A"]],
  ["Find in this document", ["⌘F"]],
  ["Toggle left / right panel", ["⌘\\", "⌥⌘\\"]],
  ["Right panel tab: Block, Document, Checks, AI, Tools", ["⌘⌥1", "…", "⌘⌥5"]],
  ["Zen, only the page", ["⌘."]],
  ["Typewriter mode", ["⌘K → typewriter"]],
  ["Visual / Markdown", ["⌘⇧M"]],
  ["Move block or list item", ["⌥↑", "⌥↓"]],
  ["Duplicate block or list item", ["⌘D"]],
  ["Move the selected table row or column", ["⌥↑", "⌥↓", "⌥←", "⌥→"]],
  ["Assistant: on the selection, else about the draft", ["⌘J"]],
  ["Accept AI suggestion, all of them", ["⌘↵", "⌘⇧↵"]],
  ["Accept ghost text", ["Tab"]],
  ["Continue writing, next suggestion", ["⌥]"]],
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
  const [unread, setUnread] = useState(false);
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ name: string; size: number; fraction: number } | null>(null);
  const [alt, setAlt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelUpload = useRef<AbortController | null>(null);

  const refresh = () =>
    listMedia()
      .then((found) => {
        setUnread(false);
        setAssets(found);
      })
      .catch(() => {
        setUnread(true);
        setAssets([]);
      });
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

  /** Moves images to the Trash, where they wait 30 days. */
  const discard = async (urls: string[]) => {
    const entries: (string | null)[] = [];
    try {
      for (const url of urls) entries.push(await deleteMedia(url));
    } catch (failure) {
      setError(failureReason(failure, "Couldn't delete it"));
    }
    setPicked(null);
    if (entries.length > 0) showTrashedToast(entries.length === 1 ? "the image" : `${entries.length} images`, entries, () => void refresh());
    await refresh();
  };

  const fileNames = useMemo(() => (assets ?? []).map((asset) => ({ value: asset.original_name })), [assets]);
  const unused = (assets ?? []).filter((asset) => asset.unused);
  const shown = (assets ?? []).filter((asset) => asset.original_name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <Dialog
      title="Image"
      aside={
        <div className="k-seg" style={{ marginLeft: "auto" }}>
          <button type="button" className={mode === "upload" ? "on" : ""} aria-pressed={mode === "upload"} onClick={() => setMode("upload")}>
            Upload
          </button>
          <button type="button" className={mode === "library" ? "on" : ""} aria-pressed={mode === "library"} onClick={() => setMode("library")}>
            Library
          </button>
        </div>
      }
      onClose={onClose}
      footer={
        <>
          {mode === "library" && picked && (
            <button className="k-btn sm bad" type="button" style={{ marginRight: "auto" }} onClick={() => void discard([picked])}>
              Delete
            </button>
          )}
          {mode === "library" && !picked && unused.length > 0 && (
            <button className="k-btn sm bad" type="button" style={{ marginRight: "auto" }} onClick={() => void discard(unused.map((asset) => asset.url))}>
              Move {unused.length} unused to the Trash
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
          <Typeahead listsMatches className="k-inp" placeholder={`Search ${assets?.length ?? 0} files…`} aria-label="Search media" value={filter} onChange={setFilter} items={fileNames} />
          {assets === null ? (
            <p className="cap">Loading…</p>
          ) : unread ? (
            <p className="err" role="alert">
              Couldn&apos;t load the library.{" "}
              <button type="button" className="k-btn xs" onClick={() => void refresh()}>
                Try again
              </button>
            </p>
          ) : shown.length === 0 ? (
            <p className="cap">{assets.length ? "Nothing matches" : "No images uploaded yet"}</p>
          ) : (
            <div className="mlib">
              {shown.map((asset) => (
                <button
                  key={asset.url}
                  type="button"
                  className={picked === asset.url ? "on" : ""}
                  aria-pressed={picked === asset.url}
                  data-tip={`${asset.original_name} · ${formatBytes(asset.byte_size)}`}
                  onClick={() => setPicked(asset.url)}
                  onDoubleClick={() => insert(asset.url)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={asset.url} alt="" loading="lazy" />
                  {asset.generated && <span className="ab-chip v gen">generated</span>}
                  <em>{asset.original_name}</em>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <div className="k-fld">
        <label htmlFor="ed-media-alt">Alt text</label>
        <textarea {...areaProps("text")} id="ed-media-alt" className="k-inp" style={{ minHeight: 64 }} placeholder="What the image shows, for someone who can't see it" value={alt} onChange={(event) => setAlt(event.target.value)} />
      </div>
      {error && <p className="err">{error}</p>}
    </Dialog>
  );
}

/** Every template, in the board's five columns, searchable (EditorParts, "Insert"). */
export function InsertMenu({ anchor, onInsert, onDescribe, onClose }: { anchor: HTMLElement; onInsert: (item: InsertItem) => void; onDescribe: (description: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(0);
  const listId = useId();
  const shown = useMemo(() => insertMatches(query), [query]);
  const active = Math.min(picked, Math.max(0, shown.length - 1));
  // A phone's keyboard would cover half the list before anything was read, so there the field waits for a tap.
  const [typeAtOnce] = useState(() => !window.matchMedia("(pointer: coarse)").matches);

  const onKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = shown.length ? (active + (event.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length : 0;
      setPicked(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (shown[active]) onInsert(shown[active].item);
    }
  };

  return (
    <Popover anchor={anchor} onClose={onClose} className="ed-insert">
      <div className="q">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <input
          {...fieldProps("search")}
          autoFocus={typeAtOnce}
          placeholder="Search blocks…"
          aria-label="Search blocks"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={listId}
          aria-activedescendant={shown.length > 0 ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPicked(0);
          }}
          onKeyDown={onKey}
        />
        <button
          type="button"
          className="chip sm"
          style={{ marginInlineStart: "auto", color: "var(--vio)" }}
          disabled={!query.trim()}
          data-tip="Type what you want, then let the AI write the block"
          onClick={() => onDescribe(query.trim())}
        >
          ✦ describe it instead
        </button>
      </div>
      <span className="k-spoken" role="status">
        {shown.length === 1 ? "1 block" : `${shown.length} blocks`}
      </span>
      {shown.length === 0 && <p className="none">No block matches “{query.trim()}”.</p>}
      <div className="ins" role="listbox" id={listId} aria-label="Blocks" data-scroll="">
        {INSERT_COLUMNS.map((groups) => (
          <div key={groups.join()} role="presentation">
            {groups.map((group) => {
              const inGroup = shown.filter((match) => match.item.group === group);
              if (inGroup.length === 0) return null;
              return (
                <div key={group} role="group" aria-labelledby={`${listId}-${group}`}>
                  <div className="gh" id={`${listId}-${group}`} role="presentation">
                    {group}
                  </div>
                  {inGroup.map((match) => {
                    const { item, mark } = match;
                    const at = shown.indexOf(match);
                    return (
                      <button
                        key={item.id}
                        id={`${listId}-${at}`}
                        type="button"
                        role="option"
                        aria-selected={at === active}
                        tabIndex={-1}
                        className={at === active ? "on" : undefined}
                        style={item.tone ? ({ "--c": item.tone } as CSSProperties) : undefined}
                        onMouseMove={() => at !== active && setPicked(at)}
                        onClick={() => onInsert(item)}
                      >
                        <i aria-hidden="true">{item.icon}</i>
                        <span>
                          <Marked text={item.label} mark={mark} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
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
    <Popover anchor={anchor} onClose={onClose} className="ed-list" align="start" menu="New document">
      <div style={{ display: "grid", gap: 8, padding: 6, width: 280 }}>
        <a role="menuitem" className="ly-it" href="/admin/new" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <div className="ly-itt">
            <h5>Blank post</h5>
            <span>N</span>
          </div>
        </a>
        {growing.map((s) => (
          <a key={s.slug} role="menuitem" className="ly-it" href={`/admin/new?series=${encodeURIComponent(s.slug)}`} style={{ "--c": "var(--vio)" } as CSSProperties}>
            <div className="ly-itt">
              <h5>Next part of {s.name}</h5>
              <span>part {s.parts.length + 1}</span>
            </div>
          </a>
        ))}
        <a role="menuitem" className="ly-it" href="/admin/new?template=bug-bounty" style={{ "--c": "var(--bad)" } as CSSProperties}>
          <div className="ly-itt">
            <h5>Bug-bounty write-up</h5>
            <span>template</span>
          </div>
        </a>
        <button className="ly-it" type="button" role="menuitem" style={{ "--c": "var(--vio)" } as CSSProperties} onClick={onFromNotes}>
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
      // From the notes the owner just gave.
      handDraft({ body: draft, outside: false });
      router.push(HANDED_DRAFT_HREF);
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
      <textarea {...areaProps("text")} className="k-inp" style={{ minHeight: 220, padding: 12 }} placeholder="Paste an outline, bullet notes, or a rough brain dump…" value={notes} onChange={(event) => setNotes(event.target.value)} />
      {busy && <Working label="Writing the draft from your notes" />}
      {!session.aiModel && session.aiReason && <p className="err">{session.aiReason}</p>}
    </Dialog>
  );
}

/** How long a notice stays, counted again once the pointer or the keys leave it. */
const TOAST_MS = 8000;

function EditorToast({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const held = hovered || focused;
  useEffect(() => {
    if (toast.sticky || held) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.sticky, held, onDismiss]);
  return (
    <div className="k-toast" style={{ "--c": toast.tone } as CSSProperties} onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <span className="ic" aria-hidden="true">
        {toast.icon}
      </span>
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
  );
}

/** The corner notices (EditorParts, "Toasts"). The region is there before any notice, so each one is read out. */
export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  return (
    <div className="k-toasts ed-toasts" role="status">
      {toasts.map((toast) => (
        <EditorToast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
