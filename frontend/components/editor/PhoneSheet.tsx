"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { fetchPostPerformance, type PostPerformance } from "../../lib/admin/analytics";
import type { RevisionDetail } from "../../lib/admin/types";
import { listReviewLinks, type ReviewLink } from "../../lib/admin/authorTools";
import type { Check } from "../../lib/editor/checks";
import { outlineOf } from "../../lib/editor/outline";
import { disabledStyleRules, STYLE_RULES } from "../../lib/editor/styleSettings";
import { AiSlot } from "./AiSlot";
import { openFold } from "./Fold";
import { onTabListKey } from "../../lib/tabKeys";
import { CodeBlocksGroup } from "./CodeBlocksGroup";
import { DocumentTab } from "./DocumentTab";
import { History, type RevisionsState } from "./HistoryPanel";
import { Outline } from "./OutlinePanel";
import { PassesStrip } from "./PassesStrip";
import type { CuttingsState } from "./useCuttings";
import type { PurposeCheck } from "./usePurposeCheck";
import type { EditorSession } from "./useEditorSession";
import { useSiteChanges } from "../../hooks/useSiteChanges";

/** The three things the phone's bar opens, in the order the board draws them (Refresh21). */
export type SheetTab = "ai" | "checks" | "details";
export type SheetSize = "half" | "full";
/** What Details shows instead of its summary rows: the full fields, or a view that is a left panel on a wide screen. */
export type DetailsView = "form" | "outline" | "history";
export type SheetState = { tab: SheetTab; size: SheetSize; view?: DetailsView } | null;

const TABS: { id: SheetTab; label: string }[] = [
  { id: "ai", label: "✦ AI" },
  { id: "checks", label: "Checks" },
  { id: "details", label: "Details" },
];

/** A drag of this many pixels moves the sheet one step: up to full, down to half, down again to closed. */
const DRAG_STEP_PX = 48;

const SEVERITY_TONE: Record<Check["severity"], string> = { error: "var(--bad)", warning: "var(--warn)", note: "var(--fnc)" };

/** The bar pinned above the keyboard toolbar: ✦ AI, Checks with its count, Details (board 21, `.mx5-eb`). */
export function PhoneSheetBar({ session, sheet, onToggle }: { session: EditorSession; sheet: SheetState; onToggle: (tab: SheetTab) => void }) {
  const problems = session.checks.length;
  return (
    <div className="ed-mbar" data-tile="editor-phone-bar" role="toolbar" aria-label="Assistant, checks and details">
      {TABS.map((tab) => (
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
    <div className={`ed-msh ${sheet.size}`} data-tile="editor-phone-sheet" role="dialog" aria-label="Assistant, checks and details">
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
        {TABS.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={sheet.tab === tab.id} tabIndex={sheet.tab === tab.id ? 0 : -1} className={sheet.tab === tab.id ? "on" : undefined} onClick={() => onChange({ ...sheet, tab: tab.id })}>
            {tab.label}
            {tab.id === "checks" && session.checks.length > 0 ? ` ${session.checks.length}` : ""}
          </button>
        ))}
      </div>
      {/* A new element per page of the sheet, so one opens at its top and not where the last was scrolled to. */}
      <div className="body" key={`${sheet.tab}:${sheet.view ?? ""}`}>
        {sheet.tab === "ai" && (
          <div className="pad">
             <AiSlot host={aiHost} />
          </div>
        )}
        {sheet.tab === "checks" && <PhoneChecks session={session} onAction={onCheckAction} />}
        {sheet.tab === "details" &&
          (sheet.view ? (
            <>
              <button type="button" className="ed-mback" onClick={() => onChange({ ...sheet, view: undefined })}>
                ‹ Details
              </button>
              <div className="pad">
                {sheet.view === "form" && <DocumentTab session={session} />}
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

function CheckCard({ tone, title, detail, children }: { tone: string; title: string; detail: ReactNode; children?: ReactNode }) {
  return (
    <div className="ed-mck" style={{ "--c": tone } as CSSProperties}>
      <div className="t">
        <i />
        {title}
      </div>
      <p>{detail}</p>
      {children && <div className="a">{children}</div>}
    </div>
  );
}

/** Each problem as a card with its fix at 44px, then the writing-style groups and the numbers (board 21, `.mx5-ck`). */
function PhoneChecks({ session, onAction }: { session: EditorSession; onAction: (check: Check) => void }) {
  const { checks, styleCounts, editor, stats, grammarOn, grammarIssues } = session;
  const disabled = disabledStyleRules();
  const styleRows = STYLE_RULES.filter((rule) => !disabled.has(rule.kind) && (styleCounts?.[rule.kind] ?? 0) > 0);
  const clear = checks.length === 0 && styleRows.length === 0;
  return (
    <>
      <PassesStrip session={session} onAction={onAction} phone />
      {clear && (
        <CheckCard tone="var(--grn)" title="All clear" detail="Nothing to fix before this goes out." />
      )}
      {checks.map((check) => (
        <CheckCard key={check.id} tone={SEVERITY_TONE[check.severity]} title={check.title} detail={check.detail}>
          {check.action && (
            <button type="button" className={check.action.ai ? "go" : undefined} onClick={() => onAction(check)}>
              {check.action.label}
            </button>
          )}
          {check.more?.map((button) => (
            <button key={button.label} type="button" disabled={button.ai && !session.aiModel} onClick={() => onAction({ ...check, action: button })}>
              {button.label}
            </button>
          ))}
        </CheckCard>
      ))}
      <CodeBlocksGroup session={session} />
      {styleRows.map((rule) => (
        <CheckCard key={rule.kind} tone="var(--warn)" title={`${rule.label} · ${styleCounts?.[rule.kind]}`} detail={rule.hint}>
          <button type="button" onClick={() => editor.storage.grammar.revealStyle(rule.kind)}>
            Show in text
          </button>
        </CheckCard>
      ))}
      <div className="ed-mmeta">
        <div>
          Words<small>{stats.words.toLocaleString()}</small>
        </div>
        <div>
          Reading time<small>{stats.readingMinutes} min</small>
        </div>
        <div>
          Links<small>{stats.links} · {stats.brokenLinks ? `${stats.brokenLinks} broken` : "all reachable"}</small>
        </div>
        <div>
          Grammar<small>{!grammarOn ? "off" : grammarIssues === null ? "checking…" : grammarIssues ? `${grammarIssues} to look at` : "clean"}</small>
        </div>
      </div>
    </>
  );
}

/**
 * Details: the facts about the document as 44px rows, and how readers get on with it once it is live. A row opens the
 * field it names in the full form; there is one sheet for this, not two (M11's separate Details sheet is gone).
 */
/** Opens the full form at the References fold, which holds the list and its health card. */
function showReferences(onOpen: (view: DetailsView) => void) {
  openFold("references");
  onOpen("form");
  // The desktop inspector keeps a hidden copy of the same fold, so pick the one that is on screen.
  window.setTimeout(() => [...document.querySelectorAll('[data-fold="references"]')].find((fold) => fold.getClientRects().length > 0)?.scrollIntoView({ block: "start" }), 150);
}

function PhoneDetails({ session, cuttings, onOpen }: { session: EditorSession; cuttings: number; onOpen: (view: DetailsView) => void }) {
  const { fields, topics, initial } = session;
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

  const topic = topics.find((candidate) => candidate.key === fields.topic)?.label ?? (fields.topic || "None");
  const summaryWords = fields.summary.trim() ? fields.summary.trim().split(/\s+/).length : 0;
  const rows: [string, string][] = [
    ["Slug", fields.slug || "—"],
    ["Topic", topic],
    ["Series", fields.seriesName ? `${fields.seriesName}${fields.seriesPart ? ` · part ${fields.seriesPart}` : ""}` : "None"],
    ["Cover", fields.coverImage ? "image" : fields.cover ? "chosen" : "auto"],
    ["Summary", summaryWords ? `${summaryWords} words` : "empty"],
    // The References fold, with its health card, lives in the full form; without this row nothing on the phone points to it.
    ...(fields.kind === "post" ? [["References", fields.references.length ? String(fields.references.length) : "none"] as [string, string]] : []),
  ];
  const headings = outlineOf(session.editor.state.doc).filter((entry) => entry.heading).length;
  return (
    <>
      <div className="ed-mmeta">
        <button type="button" onClick={() => onOpen("outline")}>
          Outline
          <small>{headings === 0 ? "no sections yet" : headings === 1 ? "1 section" : `${headings} sections`}</small>
        </button>
        <button type="button" onClick={() => onOpen("history")}>
          History
          <small>{cuttings > 0 ? `versions · ${cuttings} cut` : "versions and cuttings"}</small>
        </button>
      </div>
      <div className="ed-mmeta">
        {rows.map(([name, value]) => (
          <button key={name} type="button" onClick={() => (name === "References" ? showReferences(onOpen) : onOpen("form"))}>
            {name}
            <small>{value}</small>
          </button>
        ))}
      </div>
      {reviews.length > 0 && (
        <>
          <div className="ed-mhd">Review</div>
          <div className="ed-mck" style={{ "--c": "var(--vio)" } as CSSProperties} data-tile="editor-details-review">
            <div className="t">
              <i />
              {reviews.length} {reviews.length === 1 ? "reader" : "readers"} asked<small>review links</small>
            </div>
            <p>
              {reviewComments === 0
                ? "Nobody has commented on the draft yet."
                : `${reviewComments} ${reviewComments === 1 ? "comment" : "comments"} on the draft${reviewOpen > 0 ? `, ${reviewOpen} not yet resolved` : ""}.`}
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
