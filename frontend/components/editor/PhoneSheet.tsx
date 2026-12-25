"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { fetchPostPerformance, type PostPerformance } from "../../lib/admin/analytics";
import type { RevisionDetail } from "../../lib/admin/types";
import { listReviewLinks, type ReviewLink } from "../../lib/admin/authorTools";
import type { Check } from "../../lib/editor/checks";
import { outlineOf } from "../../lib/editor/outline";
import { AiSlot } from "./AiSlot";
import { onTabListKey } from "../../lib/tabKeys";
import { ChecksTab } from "./ChecksTab";
import { DocumentTab } from "./DocumentTab";
import { SheetIcon, type SheetIconName } from "./SheetIcon";
import { History, type RevisionsState } from "./HistoryPanel";
import { Outline } from "./OutlinePanel";
import { StartPanel } from "./startPost/StartPost";
import type { CuttingsState } from "./useCuttings";
import type { PurposeCheck } from "./usePurposeCheck";
import type { EditorSession } from "./useEditorSession";
import { useSiteChanges } from "../../hooks/useSiteChanges";
import { plural } from "../../lib/plural";
import LineIcon from "../ui/LineIcon";

/** What the phone's bar opens, in the order the board draws them (Refresh21); "Start a post" is there while its flow is under way, as on a wide screen. */
export type SheetTab = "start" | "ai" | "checks" | "details";
export type SheetSize = "half" | "full";
/** What Details shows instead of its summary rows: the full fields, or a view that is a left panel on a wide screen. */
export type DetailsView = "outline" | "history";
export type SheetState = { tab: SheetTab; size: SheetSize; view?: DetailsView } | null;

const TABS: { id: SheetTab; label: string }[] = [
  { id: "ai", label: "✦ AI" },
  { id: "checks", label: "Checks" },
  { id: "details", label: "Details" },
];

const tabsOf = (session: EditorSession): typeof TABS => (session.startPost.flow.active ? [{ id: "start", label: "Start" }, ...TABS] : TABS);

/** A step of "Start a post" fills the screen (StartPost3-Phone); the others leave the text in view. */
export const sheetFor = (tab: SheetTab): NonNullable<SheetState> => ({ tab, size: tab === "start" ? "full" : "half" });

/** A drag of this many pixels moves the sheet one step: up to full, down to half, down again to closed. */
const DRAG_STEP_PX = 48;

/** The bar pinned above the keyboard toolbar: ✦ AI, Checks with its count, Details (board 21, `.mx5-eb`). */
export function PhoneSheetBar({ session, sheet, onToggle }: { session: EditorSession; sheet: SheetState; onToggle: (tab: SheetTab) => void }) {
  const problems = session.checks.length;
  return (
    <div className="ed-mbar" data-tile="editor-phone-bar" role="toolbar" aria-label="Assistant, checks and details">
      {tabsOf(session).map((tab) => (
        <button key={tab.id} type="button" data-presence={`panel-${tab.id === "details" ? "document" : tab.id}`} className={tab.id === "ai" ? "v" : undefined} aria-pressed={sheet?.tab === tab.id} onClick={() => onToggle(tab.id)}>
          {tab.label}
          {tab.id === "checks" && problems > 0 && <em>{problems}</em>}
        </button>
      ))}
    </div>
  );
}

/**
 * The editor's side panel as one sheet on a phone (board 21, M110): the same tabs as the desktop panel, half height so
 * the text stays visible, dragged up for full. Dragging the handle down closes it.
 */
export function PhoneSheet({
  session,
  sheet,
  onChange,
  onCheckAction,
  history,
  cuttings,
  purposes,
  onCompare,
  aiHost,
}: {
  session: EditorSession;
  sheet: NonNullable<SheetState>;
  onChange: (next: SheetState) => void;
  onCheckAction: (check: Check) => void;
  history: RevisionsState;
  cuttings: CuttingsState;
  purposes: PurposeCheck;
  onCompare: (revision: RevisionDetail, label: string) => void;
  /** The AI tab, drawn once by the workspace. */
  aiHost: HTMLElement;
}) {
  const drag = useRef<number | null>(null);
  const grab = (event: ReactPointerEvent<HTMLButtonElement>) => {
    drag.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const release = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (drag.current === null) return;
    const moved = event.clientY - drag.current;
    drag.current = null;
    if (moved <= -DRAG_STEP_PX) onChange({ ...sheet, size: "full" });
    else if (moved >= DRAG_STEP_PX) stepDown();
    else if (Math.abs(moved) < 6) toggleSize();
  };
  const toggleSize = () => onChange({ ...sheet, size: sheet.size === "half" ? "full" : "half" });
  const stepDown = () => onChange(sheet.size === "full" ? { ...sheet, size: "half" } : null);

  return (
    <div className={`ed-msh ${sheet.size}`} data-chat="" data-tile="editor-phone-sheet" role="dialog" aria-label="Assistant, checks and details">
      <button
        type="button"
        className="grab"
        aria-label={sheet.size === "full" ? "Shrink the sheet" : "Enlarge the sheet"}
        onPointerDown={grab}
        onPointerUp={release}
        onPointerCancel={() => (drag.current = null)}
        // A press from a keyboard or a screen reader has no pointer travel to read; a finger is handled above.
        onClick={(event) => event.detail === 0 && toggleSize()}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          if (event.key === "ArrowUp") onChange({ ...sheet, size: "full" });
          else stepDown();
        }}
      />
      <div className="mtabs" role="tablist" aria-label="Sheet" onKeyDown={onTabListKey}>
        {tabsOf(session).map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={sheet.tab === tab.id} tabIndex={sheet.tab === tab.id ? 0 : -1} className={sheet.tab === tab.id ? "on" : undefined} onClick={() => onChange({ ...sheet, tab: tab.id })}>
            {tab.label}
            {tab.id === "checks" && session.checks.length > 0 ? ` ${session.checks.length}` : ""}
          </button>
        ))}
      </div>
      {/* A new element per page of the sheet, so one opens at its top and not where the last was scrolled to. */}
      <div className="body" key={`${sheet.tab}:${sheet.view ?? ""}`}>
        {sheet.tab === "start" && <StartPanel session={session} />}
        {sheet.tab === "ai" && (
          <div className="pad">
             <AiSlot host={aiHost} />
          </div>
        )}
        {sheet.tab === "checks" && (
          <div className="pad">
            <ChecksTab session={session} onAction={onCheckAction} />
          </div>
        )}
        {sheet.tab === "details" &&
          (sheet.view ? (
            <>
              <button type="button" className="ed-mback" onClick={() => onChange({ ...sheet, view: undefined })}>
                <LineIcon name="previous" /> Details
              </button>
              <div className="pad">
                {sheet.view === "outline" && <Outline session={session} check={purposes} />}
                {sheet.view === "history" && <History session={session} history={history} cuttings={cuttings} onCompare={onCompare} />}
              </div>
            </>
          ) : (
            <PhoneDetails session={session} cuttings={cuttings.list.length} onOpen={(view) => onChange({ ...sheet, view })} />
          ))}
      </div>
    </div>
  );
}

/**
 * Details: the outline and the versions, one press away, then the Document tab as it is on a wide screen, and how readers get on with
 * it once it is live. There is one sheet for this, not two (M11's separate Details sheet is gone).
 */
function PhoneDetails({ session, cuttings, onOpen }: { session: EditorSession; cuttings: number; onOpen: (view: DetailsView) => void }) {
  const { initial } = session;
  const [performance, setPerformance] = useState<PostPerformance | null>(null);
  const [reviews, setReviews] = useState<ReviewLink[]>([]);
  const live = initial.status === "published";
  const readToEnd = performance?.read_through ?? null;
  const mostReread = performance?.most_reread ?? null;

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    fetchPostPerformance(initial.slug, "30d", false)
      .then((found) => !cancelled && setPerformance(found))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [live, initial.slug]);

  // Who was asked to read the draft, and what they said, from the draft's review links.
  useEffect(() => {
    if (!initial.slug) return;
    let cancelled = false;
    listReviewLinks(initial.slug)
      .then((links) => !cancelled && setReviews(links.filter((link) => link.state !== "revoked")))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [initial.slug]);
  useSiteChanges(["reviews"], () => initial.slug && listReviewLinks(initial.slug).then((links) => setReviews(links.filter((link) => link.state !== "revoked")), () => undefined));
  const reviewComments = reviews.reduce((total, link) => total + link.comments, 0);
  const reviewOpen = reviews.reduce((total, link) => total + link.unresolved, 0);

  const headings = outlineOf(session.editor.state.doc).filter((entry) => entry.heading).length;
  return (
    <>
      <div className="pad">
        <div className="ed-jumps">
          <Jump icon="outline" title="Outline" about={headings === 0 ? "No sections yet" : headings === 1 ? "1 section" : `${headings} sections`} onClick={() => onOpen("outline")} />
          <Jump icon="history" title="History" about={cuttings > 0 ? `${cuttings} cut out` : "Past versions"} onClick={() => onOpen("history")} />
        </div>
        <DocumentTab session={session} />
      </div>
      {reviews.length > 0 && (
        <>
          <div className="ed-mhd">Review</div>
          <div className="ed-mck" style={{ "--c": "var(--vio)" } as CSSProperties} data-tile="editor-details-review">
            <div className="t">
              <i />
              {plural(reviews.length, "reader")} asked<small>review links</small>
            </div>
            <p>
              {reviewComments === 0
                ? "Nobody has commented on the draft yet."
                : `${plural(reviewComments, "comment")} on the draft${reviewOpen > 0 ? `, ${reviewOpen} not yet resolved` : ""}.`}
            </p>
            <div className="a">
              <a href={`/admin/tools?doc=${encodeURIComponent(initial.slug)}`}>Open comments</a>
            </div>
          </div>
        </>
      )}
      {live && readToEnd !== null && (
        <>
          <div className="ed-mhd">Readers</div>
          <div className="ed-mmeta" data-tile="editor-details-readers">
            <div>
              Read to end<small>{readToEnd}%</small>
            </div>
            {mostReread && (
              <div>
                Most re-read
                <small>
                  ¶ {mostReread.paragraph}
                  {mostReread.section ? ` ${mostReread.section}` : ""}
                </small>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** A press away from the form: another view of the sheet, as a card of its own. */
function Jump({ icon, title, about, onClick }: { icon: SheetIconName; title: string; about: string; onClick: () => void }) {
  return (
    <button type="button" className="ed-fold-h" onClick={onClick}>
      <SheetIcon name={icon} />
      <span className="tx">
        <b>{title}</b>
        <small>{about}</small>
      </span>
    </button>
  );
}
