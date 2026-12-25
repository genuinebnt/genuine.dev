"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import IconButton from "../ui/IconButton";
import { useConfirm } from "../ui/ConfirmDialog";
import { PageLine } from "../ui/ProgressLine";
import FillBar from "../ui/FillBar";
import { MenuDivider, MenuRow } from "../ui/MenuRow";
import type { MenuIconName } from "../ui/menuIcons";
import { Popover } from "./Popover";
import { COLLECTIONS } from "../../lib/library";
import { parseWordGoal } from "../../lib/editor/formState";
import { isMovable, leftViews, type LeftPanel } from "../../lib/editor/layout";
import { NEW_DOCUMENT_TAB, tabHref } from "../../lib/editor/openTabs";
import { toFix } from "../../lib/editor/checks";
import { ListenButton } from "./ListenButton";
import { useSelectedPart } from "./useSelectedPart";
import { SaveNote, saveTrouble } from "./SaveNote";
import { ReadyCount } from "./talk/ReadyCount";
import type { EditorSession } from "./useEditorSession";
import { useTabCounts } from "./RightPanel";
import { useViewSources } from "./ViewDrag";
import { runAction } from "../../lib/actions/registry";
import { plural } from "../../lib/plural";
import CloseIcon from "../ui/CloseIcon";
import LineIcon from "../ui/LineIcon";
import { KeyHint } from "../KeyHint";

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
  const { openTabs, tab, docs, layout, save, unsaved, fields, initial, workingCopy } = session;
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const counts = useTabCounts(session);
  // What waits inside a closed right panel is counted on the button that opens it.
  const hidden = layout.rightOpen ? 0 : counts.checks + counts.ai;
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
              {current && unsaved ? (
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
                  <CloseIcon size={14} />
                </span>
              )}
            </Link>
          );
        })}
        <button className="vtab add" type="button" aria-label="New document" onClick={(event) => onNew(event.currentTarget)}>
          <LineIcon name="plus" size={14} />
        </button>
      </div>
      <div className="lay k-lay">
        <ReadyCount session={session} />
        <SaveNote session={session} />
        <i />
        <div className="k-seg mono" role="group" aria-label="View">
          <button type="button" data-presence="view-visual" className={layout.view === "visual" ? "on" : ""} onClick={() => void runAction("editor.setView", { view: "visual" })}>
            Visual
          </button>
          <button type="button" data-presence="view-markdown" className={layout.view === "markdown" ? "on" : ""} onClick={() => void runAction("editor.setView", { view: "markdown" })}>
            Markdown
          </button>
        </div>
        <i />
        <button type="button" data-presence="toggle-left" className={layout.leftOpen ? "on" : ""} onClick={() => void runAction("editor.togglePanel", { side: "left" })} data-tip={"Toggle left panel ⌘\\"} aria-label="Toggle left panel" aria-pressed={layout.leftOpen}>
          <PanelIcon side="left" />
        </button>
        <button type="button" data-presence="toggle-right" className={layout.rightOpen ? "on" : ""} onClick={() => void runAction("editor.togglePanel", { side: "right" })} data-tip={"Toggle right panel ⌥⌘\\"} aria-label={hidden ? `Toggle right panel, ${hidden} waiting` : "Toggle right panel"} aria-pressed={layout.rightOpen}>
          <PanelIcon side="right" />
          {hidden > 0 && <span className="badge">{hidden}</span>}
        </button>
        <button type="button" onClick={() => void runAction("editor.toggleZen")} data-tip="Zen: only the page ⌘." aria-label="Zen">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
            <circle cx="8" cy="8" r="5.5" />
            <path d="M5.5 9.5c1.4 1.4 3.6 1.4 5 0" />
          </svg>
        </button>
        <i />
        <button className="k-btn xs" type="button" data-presence="preview" onClick={onPreview} disabled={!initial.slug}>
          Preview <KeyHint as="span" className="kb">⌘P</KeyHint>
        </button>
        {live ? (
          <button className="k-btn go xs" type="button" onClick={() => void runAction("editor.save")} disabled={save.kind === "saving"}>
            {pending ? "Publish changes" : "Update"}
          </button>
        ) : (
          <button className="k-btn go xs" type="button" onClick={onPublish}>
            Publish…
          </button>
        )}
        <button className={menu ? "on" : ""} type="button" aria-label="More for this document" aria-haspopup="menu" aria-expanded={Boolean(menu)} data-tip="More" onClick={(event) => setMenu(menu ? null : event.currentTarget)}>
          <LineIcon name="more" />
        </button>
      </div>
      {menu && <DocMenu session={session} anchor={menu} onSchedule={onSchedule} onClose={() => setMenu(null)} />}
    </div>
  );
}

type DocumentAction = { label: string; icon: MenuIconName; bad?: boolean; run: () => void };

/** Behind ⋯: Start a post, Duplicate, Schedule, Unpublish and Discard changes, whichever the document's state allows. */
function DocMenu({ session, anchor, onSchedule, onClose }: { session: EditorSession; anchor: HTMLElement; onSchedule: () => void; onClose: () => void }) {
  const { fields, initial, aiModel, startOpen, startPost, workingCopy, takeLive, duplicate } = session;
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
    if (sure) await takeLive();
  };
  const actions: (DocumentAction & { shown: boolean })[] = [
    { label: "Start a post", icon: "star", shown: Boolean(aiModel) && !startOpen && status === "draft", run: () => startPost.dispatch({ type: "begin" }) },
    { label: "Duplicate", icon: "duplicate", shown: Boolean(initial.slug), run: () => void duplicate() },
    { label: status === "scheduled" ? "Reschedule" : "Schedule", icon: "clock", shown: status !== "published", run: onSchedule },
    { label: "Unpublish", icon: "hide", shown: status === "published", run: () => void runAction("editor.unpublish") },
    { label: "Discard changes", icon: "bin", bad: true, shown: status === "published" && Boolean(workingCopy.pending), run: () => void discard() },
  ];
  return (
    <Popover anchor={anchor} align="end" onClose={onClose} className="ed-list" menu="Document actions">
      {actions.filter((action) => action.shown).map((item) => (
        <Fragment key={item.label}>
          {item.bad && <MenuDivider />}
          <MenuRow
            icon={item.icon}
            bad={item.bad}
            onClick={() => {
              onClose();
              item.run();
            }}
          >
            {item.label}
          </MenuRow>
        </Fragment>
      ))}
    </Popover>
  );
}

/** The phone's top bar (Mobile board, `.mh`): close, status, whether it's saved, Publish. */
export function PhoneBar({ session, onPublish }: { session: EditorSession; onPublish: () => void }) {
  const { fields, save, unsaved, workingCopy, leave } = session;
  const trouble = saveTrouble(session);
  const pending = fields.status !== "draft" ? workingCopy.pending : null;
  const [reason, setReason] = useState<HTMLElement | null>(null);
  const status = fields.status;
  const live = status === "published";
  const savedColour = trouble ? "var(--bad)" : unsaved ? "var(--warn)" : "var(--grn)";
  const saved = trouble ? "not saved" : save.kind === "saving" ? "saving" : pending ? "pending changes" : unsaved ? "unsaved" : "saved";

  return (
    <div className="ed-mh">
      <PageLine edge label="Page progress" />
      <IconButton label="Close the editor" onClick={() => leave("/admin")}>
        <CloseIcon size={14} />
      </IconButton>
      <span className="k-pill c" style={{ "--c": STATUS_COLOUR[status] } as CSSProperties}>
        {live ? "LIVE" : status.toUpperCase()}
      </span>
      <span className="sp" />
      <ReadyCount session={session} />
      {trouble ? (
        <button type="button" className="cap" style={{ color: savedColour }} aria-haspopup="dialog" aria-expanded={Boolean(reason)} onClick={(event) => setReason(reason ? null : event.currentTarget)}>
          ● {saved}
        </button>
      ) : (
        <span className="cap" style={{ color: savedColour }}>
          ● <span className="tx">{saved}</span>
        </span>
      )}
      {reason && trouble && (
        <Popover anchor={reason} align="end" onClose={() => setReason(null)} className="ed-why">
          <b>Couldn&apos;t save {status === "draft" ? "this draft" : "your changes"}</b>
          <p>{trouble.message}</p>
          <button
            type="button"
            className="k-btn go sm"
            onClick={() => {
              setReason(null);
              trouble.again();
            }}
          >
            Try again
          </button>
        </Popover>
      )}
      {live ? (
        <button className="k-btn go xs" type="button" onClick={() => void runAction("editor.save")} disabled={save.kind === "saving"}>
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
  const { layout } = session;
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
            data-presence={`panel-${id}`}
            className={layout.leftOpen && layout.left === id ? "on" : ""}
            onClick={() => void runAction("editor.selectActivity", { panel: id })}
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
export function StatusBar({ session, where, revisions }: { session: EditorSession; where: ReactNode; revisions: number }) {
  const { save, unsaved, stats, checks, aiModel } = session;
  const trouble = saveTrouble(session);
  const problems = toFix(checks);
  const goal = parseWordGoal(session.fields.wordGoal);
  const synced = !unsaved && save.kind !== "saving";
  const selected = useSelectedPart(session.layout.view === "visual" ? session.editor : null, stats.readingMinutes);
  return (
    <div className="statusb">
      <span className={synced ? "ok" : trouble ? "bad" : "warn"}>
        ● {synced ? "Synced" : save.kind === "saving" ? "Saving" : "Unsaved"}
        {revisions > 0 ? ` · v${revisions}` : ""}
      </span>
      {goal ? (
        <span className="goal" data-tip={`${Math.round((stats.words / goal) * 100)}% of the ${goal.toLocaleString()}-word goal`}>
          <b>
            {selected && <span className="part">{selected.words.toLocaleString()} of </span>}
            {stats.words.toLocaleString()}
          </b>{" "}
          / {goal.toLocaleString()} words
          <FillBar fraction={stats.words / goal} label="Word goal" color={stats.words >= goal ? "var(--grn)" : undefined} />
        </span>
      ) : (
        <b>
          {selected && <span className="part">{selected.words.toLocaleString()} of </span>}
          {stats.words.toLocaleString()} words
        </b>
      )}
      <span>
        {selected && <span className="part">{selected.time} of </span>}
        {stats.readingMinutes} min read
      </span>
      {session.editor && session.layout.view === "visual" && <ListenButton editor={session.editor} />}
      {problems > 0 && (
        <button type="button" className="warn" onClick={() => void runAction("editor.openPanel", { panel: "checks" })}>
          ▲ {plural(problems, "check")}
        </button>
      )}
      <span className="where">{where}</span>
      <span className="sp" />
      <span className={aiModel ? "vio" : undefined}>✦ AI {aiModel ? "on" : "off"}</span>
      <button type="button" onClick={() => void runAction("editor.toggleShortcuts")}>
        <KeyHint>⌘/</KeyHint> shortcuts
      </button>
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("open-cmdk"))}>
        <KeyHint>⌘K</KeyHint> commands
      </button>
    </div>
  );
}
