"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { useConfirm } from "../ui/ConfirmDialog";
import IconButton from "../ui/IconButton";
import { Popover } from "./Popover";
import { COLLECTIONS } from "../../lib/library";
import { parseWordGoal } from "../../lib/editor/formState";
import { describeSaveState, hasUnsavedChanges } from "../../lib/editor/saveState";
import { describeChange, describePending } from "../../lib/editor/workingCopy";
import { adminGet } from "../../lib/admin/client";
import { isMovable, isZen, leftViews, type LeftPanel } from "../../lib/editor/layout";
import { NEW_DOCUMENT_TAB, tabHref } from "../../lib/editor/openTabs";
import { toFix } from "../../lib/editor/checks";
import { ListenButton } from "./ListenButton";
import type { EditorSession } from "./useEditorSession";
import { useTabCounts } from "./RightPanel";
import { useViewSources } from "./ViewDrag";

const KIND_COLLECTION: Record<string, keyof typeof COLLECTIONS> = { post: "posts", wiki: "wiki", page: "pages", til: "til" };

/** The colour a document's tab and Explorer row carry: its collection's. */
export function kindColour(kind: string | undefined): string {
  const collection = kind ? KIND_COLLECTION[kind] : undefined;
  return collection ? COLLECTIONS[collection].color : "var(--dim)";
}

/** A document's name in tabs: its slug, under its collection's folder for wiki and pages. */
export function tabName(slug: string, kind: string | undefined): string {
  if (slug === NEW_DOCUMENT_TAB) return "untitled";
  return kind === "wiki" ? `wiki/${slug}` : kind === "page" ? `pages/${slug}` : slug;
}

const STATUS_COLOUR = { draft: "var(--warn)", scheduled: "var(--vio)", published: "var(--grn)" } as const;

function PanelIcon({ side }: { side: "left" | "right" }) {
  const fill = side === "left" ? { x: 2.5, line: "M6.5 2.5v11" } : { x: 9.5, line: "M9.5 2.5v11" };
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
      <rect className="fillp" x={fill.x} y="3.5" width="4" height="9" rx="1" fill="currentColor" stroke="none" />
      <path d={fill.line} />
    </svg>
  );
}

/** The strip of open documents, and the view and panel switches at its right. */
export function DocTabs({ session, onNew, onClose }: { session: EditorSession; onNew: (anchor: HTMLElement) => void; onClose: (tab: string) => void }) {
  const { openTabs, tab, docs, layout, dispatchLayout, save, fields } = session;
  const dirty = hasUnsavedChanges(save);
  return (
    <div className="vtabs">
      <div className="scroll">
        {openTabs.map((open) => {
          const current = open === tab;
          const kind = current ? fields.kind : docs.find((doc) => doc.slug === open)?.kind;
          return (
            <Link key={open} className={`vtab${current ? " on" : ""}`} href={tabHref(open)} style={{ "--c": kindColour(kind) } as CSSProperties}>
              <span className="k" />
              {tabName(current && fields.slug ? fields.slug : open, kind)}
              {current && dirty ? (
                <span className="dirty" data-tip="Unsaved changes" />
              ) : (
                <span
                  className="x"
                  role="button"
                  tabIndex={0}
                  aria-label={`Close ${open}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onClose(open);
                  }}
                >
                  ×
                </span>
              )}
            </Link>
          );
        })}
        <button className="vtab add" type="button" aria-label="New document" onClick={(event) => onNew(event.currentTarget)}>
          +
        </button>
      </div>
      <div className="lay k-lay">
        <div className="k-seg mono" role="group" aria-label="View">
          <button type="button" className={layout.view === "visual" ? "on" : ""} onClick={() => dispatchLayout({ type: "setView", view: "visual" })}>
            Visual
          </button>
          <button type="button" className={layout.view === "markdown" ? "on" : ""} onClick={() => dispatchLayout({ type: "setView", view: "markdown" })}>
            Markdown
          </button>
        </div>
        <i />
        <button type="button" className={layout.leftOpen ? "on" : ""} onClick={() => dispatchLayout({ type: "toggleLeft" })} data-tip="Toggle left panel ⌘\\" aria-label="Toggle left panel" aria-pressed={layout.leftOpen}>
          <PanelIcon side="left" />
        </button>
        <button type="button" className={layout.rightOpen ? "on" : ""} onClick={() => dispatchLayout({ type: "toggleRight" })} data-tip="Toggle right panel ⌥⌘\\" aria-label="Toggle right panel" aria-pressed={layout.rightOpen}>
          <PanelIcon side="right" />
        </button>
        <button type="button" className={isZen(layout) ? "on" : ""} onClick={() => dispatchLayout({ type: "toggleZen" })} data-tip="Zen: hide both panels ⌘." aria-label="Zen">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
            <circle cx="8" cy="8" r="5.5" />
            <path d="M5.5 9.5c1.4 1.4 3.6 1.4 5 0" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/** Re-renders every few seconds so "Saved 4 s ago" stays true. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * "Publish changes" on a post with pending changes: says what readers are about to see, then saves the post. The live text
 * is read first so the dialog can count what changes; if it cannot be read the save still goes ahead.
 */
function usePublishChanges(session: EditorSession) {
  const { persist, initial, markdown } = session;
  const confirm = useConfirm();
  return async () => {
    const live = await adminGet(initial.slug).catch(() => null);
    const summary = live ? describeChange(live.body_markdown, markdown()) : null;
    const go = await confirm({
      title: `Publish changes to “${session.fields.title || "Untitled"}”`,
      body: `${summary ? `${summary}. ` : ""}Readers see these changes as soon as you publish. Subscribers are not emailed again.`,
      confirmLabel: "Publish changes",
      cancelLabel: "Keep editing",
    });
    if (go) await persist();
  };
}

/** The phone's top bar (Mobile board, `.mh`): close, status, whether it's saved, Publish. */
export function PhoneBar({ session, onPublish }: { session: EditorSession; onPublish: () => void }) {
  const { fields, save, persist, workingCopy } = session;
  const pending = fields.status !== "draft" ? workingCopy.pending : null;
  const publishChanges = usePublishChanges(session);
  const router = useRouter();
  const confirm = useConfirm();
  const [reason, setReason] = useState<HTMLElement | null>(null);
  const status = fields.status;
  const live = status === "published";
  const savedColour = save.kind === "failed" ? "var(--bad)" : hasUnsavedChanges(save) ? "var(--warn)" : "var(--grn)";
  const saved = save.kind === "failed" ? "not saved" : save.kind === "saving" ? "saving" : pending ? "pending changes" : hasUnsavedChanges(save) ? "unsaved" : "saved";

  const close = async () => {
    if (hasUnsavedChanges(save) && !(await confirm({ title: "Leave without saving?", body: "This draft has changes that aren't saved yet. Leaving drops them.", confirmLabel: "Discard", cancelLabel: "Keep editing", danger: true }))) return;
    router.push("/admin");
  };

  return (
    <div className="ed-mh">
      <IconButton label="Close the editor" onClick={() => void close()}>
        ×
      </IconButton>
      <span className="k-pill c" style={{ "--c": STATUS_COLOUR[status] } as CSSProperties}>
        {live ? "LIVE" : status.toUpperCase()}
      </span>
      <span className="sp" />
      {save.kind === "failed" ? (
        <button type="button" className="cap" style={{ color: savedColour }} aria-haspopup="dialog" aria-expanded={Boolean(reason)} onClick={(event) => setReason(reason ? null : event.currentTarget)}>
          ● {saved}
        </button>
      ) : (
        <span className="cap" style={{ color: savedColour }}>
          ● {saved}
        </span>
      )}
      {reason && save.kind === "failed" && (
        <Popover anchor={reason} align="end" onClose={() => setReason(null)} className="ed-why">
          <b>Couldn&apos;t save this draft</b>
          <p>{save.message}</p>
          <button
            type="button"
            className="k-btn go sm"
            onClick={() => {
              setReason(null);
              void persist();
            }}
          >
            Try again
          </button>
        </Popover>
      )}
      {live ? (
        <button className="k-btn go xs" type="button" onClick={() => void (pending ? publishChanges() : persist())} disabled={save.kind === "saving"}>
          {pending ? "Publish changes" : "Update"}
        </button>
      ) : (
        <button className="k-btn go xs" type="button" onClick={onPublish}>
          Publish
        </button>
      )}
    </div>
  );
}

/** The document bar: where it lives, its title and status, how it stands, and what to do next. */
export function DocBar({
  session,
  onPublish,
  onSchedule,
  onPreview,
}: {
  session: EditorSession;
  onPublish: () => void;
  onSchedule: () => void;
  onPreview: () => void;
}) {
  const { fields, save, initial, duplicate, unpublish, persist, aiModel, startOpen, startPost, workingCopy } = session;
  const confirm = useConfirm();
  const publishChanges = usePublishChanges(session);
  const now = useNow(4000);
  const pending = fields.status !== "draft" ? workingCopy.pending : null;
  const discard = async () => {
    const sure = await confirm({
      title: "Discard your pending changes?",
      body: "The live post stays as it is. Your pending text is set aside, not deleted: it stays on the server until you edit the post again.",
      confirmLabel: "Discard changes",
      cancelLabel: "Keep editing",
      danger: true,
    });
    if (sure) await workingCopy.discard().catch(() => undefined);
  };
  const collection = COLLECTIONS[KIND_COLLECTION[fields.kind] ?? "everything"];
  const status = fields.status;
  const live = status === "published";
  const savedColour = save.kind === "failed" ? "var(--bad)" : hasUnsavedChanges(save) ? "var(--warn)" : "var(--grn)";
  const folder = status === "draft" ? "Drafts" : status === "scheduled" ? "Scheduled" : "Live";
  return (
    <div className="subbar">
      <span className="crumb">
        <Link href="/admin">Library</Link>
        <span>/</span>
        <Link href={collection.href}>{collection.label}</Link>
        <span>/</span>
        <span>{folder}</span>
      </span>
      <span className="k-vr" />
      <span className="wtitle">{fields.title || "Untitled"}</span>
      <span className="k-pill c" style={{ "--c": STATUS_COLOUR[status] } as CSSProperties}>
        {live ? "LIVE" : status.toUpperCase()}
      </span>
      <div className="sbr">
        <span className="ed-saved" style={{ "--c": savedColour } as CSSProperties} data-tip={save.kind === "failed" ? save.message : undefined}>
          {save.kind === "failed" ? `Not saved · ${save.message}` : pending ? describePending(pending, now) : describeSaveState(save, now)}
        </span>
        <span className="k-vr" />
        {aiModel && !startOpen && status === "draft" && (
          <button className="k-btn xs" type="button" onClick={() => startPost.dispatch({ type: "begin" })}>
            Start a post
          </button>
        )}
        {initial.slug && (
          <button className="k-btn xs" type="button" onClick={() => void duplicate()}>
            Duplicate
          </button>
        )}
        <button className="k-btn xs" type="button" onClick={onPreview} disabled={!initial.slug}>
          Preview <span className="kb">⌘P</span>
        </button>
        {live ? (
          <>
            {pending && (
              <button className="k-btn xs" type="button" onClick={() => void discard()}>
                Discard changes
              </button>
            )}
            <button className="k-btn xs" type="button" onClick={() => void unpublish()}>
              Unpublish
            </button>
            <button className="k-btn go xs" type="button" style={{ height: 30 }} onClick={() => void (pending ? publishChanges() : persist())} disabled={save.kind === "saving"}>
              {pending ? "Publish changes" : "Update"}
            </button>
          </>
        ) : (
          <>
            <button className="k-btn xs" type="button" onClick={onSchedule}>
              {status === "scheduled" ? "Reschedule" : "Schedule"}
            </button>
            <button className="k-btn go xs" type="button" style={{ height: 30 }} onClick={onPublish}>
              Publish…
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const ACTIVITIES: Record<LeftPanel, { label: string; icon: React.ReactNode }> = {
  files: {
    label: "Files",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 3.5h4l1.5 1.5h5.5v7.5h-11z" />
      </svg>
    ),
  },
  outline: {
    label: "Outline",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <path d="M3 4h10M5.5 8H13M5.5 12H13" />
      </svg>
    ),
  },
  find: {
    label: "Find and replace",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
      </svg>
    ),
  },
  history: {
    label: "History",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="5.5" />
        <path d="M8 5v3l2 1.5" />
      </svg>
    ),
  },
  checks: {
    label: "Checks",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="8" cy="8" r="5.5" />
        <path d="m5.5 8.2 1.8 1.8 3.2-3.6" />
      </svg>
    ),
  },
  ai: {
    label: "AI",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 2.2l1.5 4.3 4.3 1.5-4.3 1.5L8 13.8 6.5 9.5 2.2 8l4.3-1.5z" />
      </svg>
    ),
  },
};

/** The activity bar: which left panel shows; picking the open one closes it. */
export function ActivityBar({ session, historyCount }: { session: EditorSession; historyCount: number }) {
  const { layout, dispatchLayout } = session;
  const counts = useTabCounts(session);
  const viewSource = useViewSources();
  return (
    <nav className="act" aria-label="Panels">
      {leftViews(layout).map((id) => {
        const activity = ACTIVITIES[id];
        const count = id === "history" ? historyCount : id === "checks" || id === "ai" ? counts[id] : 0;
        return (
          <button
            key={id}
            type="button"
            className={layout.leftOpen && layout.left === id ? "on" : ""}
            onClick={() => dispatchLayout({ type: "activity", panel: id })}
            aria-label={activity.label}
            data-tip={isMovable(id) ? `${activity.label} · drag to the right panel` : activity.label}
            {...viewSource(id)}
          >
            {activity.icon}
            {count > 0 && <span className="badge">{count}</span>}
          </button>
        );
      })}
      <span className="sp" />
      <Link href="/admin/settings" aria-label="Editor settings" data-tip="Editor settings">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6.9 1.5h2.2l.4 1.8 1.2.5 1.6-1 1.5 1.5-1 1.6.5 1.2 1.8.4v2.2l-1.8.4-.5 1.2 1 1.6-1.5 1.5-1.6-1-1.2.5-.4 1.8H6.9l-.4-1.8-1.2-.5-1.6 1-1.5-1.5 1-1.6-.5-1.2-1.8-.4V6.9l1.8-.4.5-1.2-1-1.6 1.5-1.5 1.6 1 1.2-.5z" />
          <circle cx="8" cy="8" r="2.2" />
        </svg>
      </Link>
    </nav>
  );
}

/** The status bar: sync, size, checks, where the cursor is, and the two keys worth knowing. */
export function StatusBar({ session, where, revisions, onShortcuts }: { session: EditorSession; where: string; revisions: number; onShortcuts: () => void }) {
  const { save, stats, checks, aiModel, dispatchLayout } = session;
  const problems = toFix(checks);
  const goal = parseWordGoal(session.fields.wordGoal);
  const synced = !hasUnsavedChanges(save) && save.kind !== "saving";
  return (
    <div className="statusb">
      <span className={synced ? "ok" : save.kind === "failed" ? "bad" : "warn"}>
        ● {synced ? "Synced" : save.kind === "saving" ? "Saving" : "Unsaved"}
        {revisions > 0 ? ` · v${revisions}` : ""}
      </span>
      {goal ? (
        <span className="goal" data-tip={`${Math.round((stats.words / goal) * 100)}% of the ${goal.toLocaleString()}-word goal`}>
          <b>{stats.words.toLocaleString()}</b> / {goal.toLocaleString()} words
          <span className="ed-prog" role="progressbar" aria-label="Word goal" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(stats.words, goal)}>
            <u style={{ width: `${Math.min(100, (stats.words / goal) * 100)}%` }} className={stats.words >= goal ? "met" : undefined} />
          </span>
        </span>
      ) : (
        <b>{stats.words.toLocaleString()} words</b>
      )}
      <span>{stats.readingMinutes} min read</span>
      {session.editor && session.layout.view === "visual" && <ListenButton editor={session.editor} />}
      {problems > 0 && (
        <button type="button" className="warn" onClick={() => dispatchLayout({ type: "openRight", tab: "checks" })}>
          ▲ {problems} check{problems === 1 ? "" : "s"}
        </button>
      )}
      <span>{where}</span>
      <span className="sp" />
      <span className={aiModel ? "vio" : undefined}>✦ AI {aiModel ? "on" : "off"}</span>
      <button type="button" onClick={onShortcuts}>
        <kbd>⌘/</kbd> shortcuts
      </button>
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("open-cmdk"))}>
        <kbd>⌘K</kbd> commands
      </button>
    </div>
  );
}
