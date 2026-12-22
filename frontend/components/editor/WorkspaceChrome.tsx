"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import IconButton from "../ui/IconButton";
import { useConfirm } from "../ui/ConfirmDialog";
import { Popover } from "./Popover";
import { COLLECTIONS } from "../../lib/library";
import { parseWordGoal } from "../../lib/editor/formState";
import { hasUnsavedChanges } from "../../lib/editor/saveState";
import { describeChange } from "../../lib/editor/workingCopy";
import { adminGet } from "../../lib/admin/client";
import { isMovable, leftViews, type LeftPanel } from "../../lib/editor/layout";
import { NEW_DOCUMENT_TAB, tabHref } from "../../lib/editor/openTabs";
import { toFix } from "../../lib/editor/checks";
import { ListenButton } from "./ListenButton";
import { SaveNote } from "./SaveNote";
import type { EditorSession } from "./useEditorSession";
import { useTabCounts } from "./RightPanel";
import { useViewSources } from "./ViewDrag";

const KIND_COLLECTION: Record<string, keyof typeof COLLECTIONS> = { post: "posts", wiki: "wiki", page: "pages", til: "til" };

/** The colour a document's tab and Explorer row carry: its collection's. */
export function kindColour(kind: string | undefined): string {
  const collection = kind ? KIND_COLLECTION[kind] : undefined;
  return collection ? COLLECTIONS[collection].color : "var(--dim)";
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

const STATUS_WORD = { draft: "draft", scheduled: "scheduled", published: "live" } as const;

/** What an open document's tab says: its title, or its slug until the list of documents has loaded. */
function tabTitle(open: string, session: EditorSession): string {
  if (open === session.tab) return session.fields.title || "Untitled";
  if (open === NEW_DOCUMENT_TAB) return "Untitled";
  return session.docs.find((doc) => doc.slug === open)?.title || open;
}

/**
 * The editor's one row of its own (EditorRoom board, section 1): the open documents, each by its title with the current one's
 * status, then whether it is saved, the view and panel switches, and what to do next. What is not needed often sits behind ⋯.
 */
export function DocRow({
  session,
  onNew,
  onClose,
  onPublish,
  onSchedule,
  onPreview,
}: {
  session: EditorSession;
  onNew: (anchor: HTMLElement) => void;
  onClose: (tab: string) => void;
  onPublish: () => void;
  onSchedule: () => void;
  onPreview: () => void;
}) {
  const { openTabs, tab, docs, layout, dispatchLayout, save, fields, initial, persist, workingCopy } = session;
  const publishChanges = usePublishChanges(session);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const dirty = hasUnsavedChanges(save);
  const live = fields.status === "published";
  const pending = live ? workingCopy.pending : null;
  // With many documents open the row scrolls, and the open one must not be the tab that is out of sight.
  const currentTab = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // A block body on purpose: Chrome's scrollIntoView returns a promise, which React would call as the cleanup.
    currentTab.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab, openTabs.length]);
  return (
    <div className="vtabs">
      <div className="scroll">
        {openTabs.map((open) => {
          const current = open === tab;
          const title = tabTitle(open, session);
          const kind = current ? fields.kind : docs.find((doc) => doc.slug === open)?.kind;
          return (
            <Link key={open} ref={current ? currentTab : undefined} className={`vtab${current ? " on" : ""}`} href={tabHref(open)} data-tip={title} style={{ "--c": kindColour(kind) } as CSSProperties}>
              <span className="k" />
              <span className="tx">{title}</span>
              {current && <span className="cap">{STATUS_WORD[fields.status]}</span>}
              {current && dirty ? (
                <span className="dirty" data-tip="Unsaved changes" />
              ) : (
                <span
                  className="x"
                  role="button"
                  tabIndex={0}
                  aria-label={`Close ${title}`}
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
        <SaveNote session={session} />
        <i />
        <div className="k-seg mono" role="group" aria-label="View">
          <button type="button" className={layout.view === "visual" ? "on" : ""} onClick={() => dispatchLayout({ type: "setView", view: "visual" })}>
            Visual
          </button>
          <button type="button" className={layout.view === "markdown" ? "on" : ""} onClick={() => dispatchLayout({ type: "setView", view: "markdown" })}>
            Markdown
          </button>
        </div>
        <i />
        <button type="button" className={layout.leftOpen ? "on" : ""} onClick={() => dispatchLayout({ type: "toggleLeft" })} data-tip={"Toggle left panel ⌘\\"} aria-label="Toggle left panel" aria-pressed={layout.leftOpen}>
          <PanelIcon side="left" />
        </button>
        <button type="button" className={layout.rightOpen ? "on" : ""} onClick={() => dispatchLayout({ type: "toggleRight" })} data-tip={"Toggle right panel ⌥⌘\\"} aria-label="Toggle right panel" aria-pressed={layout.rightOpen}>
          <PanelIcon side="right" />
        </button>
        <button type="button" onClick={() => dispatchLayout({ type: "toggleZen" })} data-tip="Zen: only the page ⌘." aria-label="Zen">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
            <circle cx="8" cy="8" r="5.5" />
            <path d="M5.5 9.5c1.4 1.4 3.6 1.4 5 0" />
          </svg>
        </button>
        <i />
        <button className="k-btn xs" type="button" onClick={onPreview} disabled={!initial.slug}>
          Preview <span className="kb">⌘P</span>
        </button>
        {live ? (
          <button className="k-btn go xs" type="button" onClick={() => void (pending ? publishChanges() : persist())} disabled={save.kind === "saving"}>
            {pending ? "Publish changes" : "Update"}
          </button>
        ) : (
          <button className="k-btn go xs" type="button" onClick={onPublish}>
            Publish…
          </button>
        )}
        <button className={menu ? "on" : ""} type="button" aria-label="More for this document" aria-haspopup="menu" aria-expanded={Boolean(menu)} data-tip="More" onClick={(event) => setMenu(menu ? null : event.currentTarget)}>
          ⋯
        </button>
      </div>
      {menu && <DocMenu session={session} anchor={menu} onSchedule={onSchedule} onClose={() => setMenu(null)} />}
    </div>
  );
}

/** Behind ⋯: Start a post, Duplicate, Schedule, Unpublish and Discard changes, whichever the document's state allows. */
function DocMenu({ session, anchor, onSchedule, onClose }: { session: EditorSession; anchor: HTMLElement; onSchedule: () => void; onClose: () => void }) {
  const { fields, initial, aiModel, startOpen, startPost, workingCopy, duplicate, unpublish } = session;
  const confirm = useConfirm();
  const { status } = fields;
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
  const items = [
    { label: "Start a post", shown: Boolean(aiModel) && !startOpen && status === "draft", run: () => startPost.dispatch({ type: "begin" }) },
    { label: "Duplicate", shown: Boolean(initial.slug), run: () => void duplicate() },
    { label: status === "scheduled" ? "Reschedule" : "Schedule", shown: status !== "published", run: onSchedule },
    { label: "Unpublish", shown: status === "published", run: () => void unpublish() },
    { label: "Discard changes", shown: status === "published" && Boolean(workingCopy.pending), run: () => void discard() },
  ].filter((item) => item.shown);
  return (
    <Popover anchor={anchor} align="end" onClose={onClose} className="ed-list">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => {
            onClose();
            item.run();
          }}
        >
          {item.label}
        </button>
      ))}
    </Popover>
  );
}

/** The phone's top bar (Mobile board, `.mh`): close, status, whether it's saved, Publish. */
export function PhoneBar({ session, onPublish }: { session: EditorSession; onPublish: () => void }) {
  const { fields, save, persist, workingCopy, leave } = session;
  const pending = fields.status !== "draft" ? workingCopy.pending : null;
  const publishChanges = usePublishChanges(session);
  const [reason, setReason] = useState<HTMLElement | null>(null);
  const status = fields.status;
  const live = status === "published";
  const savedColour = save.kind === "failed" ? "var(--bad)" : hasUnsavedChanges(save) ? "var(--warn)" : "var(--grn)";
  const saved = save.kind === "failed" ? "not saved" : save.kind === "saving" ? "saving" : pending ? "pending changes" : hasUnsavedChanges(save) ? "unsaved" : "saved";

  return (
    <div className="ed-mh">
      <IconButton label="Close the editor" onClick={() => leave("/admin")}>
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
      <span className="where">{where}</span>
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
