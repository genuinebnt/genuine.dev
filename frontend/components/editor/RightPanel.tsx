"use client";

import { SmoothFill } from "../SmoothFill";
import { Fragment, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { EditorInsights } from "./EditorInsights";
import type { Check } from "../../lib/editor/checks";
import { readinessOf } from "../../lib/editor/readiness";
import { isMovable, rightViews, type RightTab } from "../../lib/editor/layout";
import { onTabListKey } from "../../lib/tabKeys";
import { activeVoiceSample, usual } from "../../lib/editor/voice";
import { disabledStyleRules, STYLE_RULES } from "../../lib/editor/styleSettings";
import { MODEL_FIXED_KINDS, type StyleKind } from "../../lib/editor/styleChecks";
import { runCheckAction } from "./aiTasks";
import { runStylePass } from "./passTools";
import { AiSlot } from "./AiSlot";
import { mendDirectives } from "./aiTasks";
import { BlockTab } from "./BlockTab";
import { DocumentTab } from "./DocumentTab";
import { aiSuggestion } from "./extensions/aiSuggestion";
import { Outline } from "./OutlinePanel";
import { PanelGrip } from "./PanelGrip";
import { PanelHeader } from "./PanelHeader";
import { ToolsTab } from "./ToolsTab";
import { BlockUpgrades } from "./BlockUpgrades";
import { CodeBlocksGroup } from "./CodeBlocksGroup";
import { SplitCard } from "./SplitCard";
import { StartPanel } from "./startPost/StartPost";
import { PassesStrip } from "./PassesStrip";
import { VisualPassCard } from "./VisualPassCard";
import { useViewSources } from "./ViewDrag";
import type { PurposeCheck } from "./usePurposeCheck";
import type { EditorSession } from "./useEditorSession";
import { runAction } from "../../lib/actions/registry";

const TABS: Record<RightTab, { label: string; name: string }> = {
  block: { label: "Block", name: "Block" },
  document: { label: "Document", name: "Document" },
  checks: { label: "Checks", name: "Checks" },
  ai: { label: "✦ AI", name: "AI" },
  tools: { label: "Tools", name: "Tools" },
  start: { label: "Start a post", name: "Start a post" },
  outline: { label: "Outline", name: "Outline" },
};

/** What the Checks tab offers per style rule: padding words fix in one go, the rest are looked at one by one. */
const STYLE_ACTION: Record<StyleKind, { label: string; fixAll: boolean }> = {
  hedging: { label: "Fix all", fixAll: true },
  "vague-claim": { label: "Review", fixAll: false },
  "long-sentence": { label: "Review", fixAll: false },
  "passive-chain": { label: "Review", fixAll: false },
  "repeated-opening": { label: "Review", fixAll: false },
  consistency: { label: "Review", fixAll: false },
};

const STYLE_TONE: Record<StyleKind, string> = {
  hedging: "var(--vio)",
  "vague-claim": "var(--warn)",
  "long-sentence": "var(--acc)",
  "passive-chain": "var(--acc)",
  "repeated-opening": "var(--acc)",
  consistency: "var(--warn)",
};

/** The style rows' buttons act on the document only, so they need none of the layout hooks a check's button can ask for. */
const noUi = { focusField: () => {}, showLine: () => {} };

const SEVERITY_CLASS: Record<Check["severity"], string> = { error: "e", warning: "w", note: "i" };

/** The Checks tab: how ready the document is, each problem with its fix, and its numbers. */
export function ChecksTab({ session, onAction }: { session: EditorSession; onAction: (check: Check) => void }) {
  const { checks, stats, grammarOn, grammarIssues, styleCounts, editor, rendered, drift } = session;
  const styleTotal = Object.values(styleCounts ?? {}).reduce((sum, n) => sum + n, 0);
  const modelSentences = MODEL_FIXED_KINDS.reduce((sum, kind) => sum + (styleCounts?.[kind] ?? 0), 0);
  const voiceSample = activeVoiceSample();
  const { label, tone, blockers, advice, notes } = readinessOf(checks);
  const mendable = checks.filter((check) => check.action?.run.kind === "mendDirective").length;
  const leftForYou = checks.filter((check) => check.area === "directives" && check.action?.run.kind !== "mendDirective").length;
  // Each problem takes a share off a full bar; a clean document is the whole bar, in green.
  const ready = Math.max(8, 100 - (blockers + advice) * 14 - notes * 4);
  // Until the first render settles the directive and link checks haven't run; "all clear" would be a guess.
  const summary = rendered === null ? "checking…" : label;

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="k-rdbar" style={{ "--c": tone } as CSSProperties}>
        <div className="t">
          <span>Ready to publish</span>
          <b>{summary}</b>
        </div>
        <i>
          <SmoothFill percent={checks.length ? ready : 100} />
        </i>
      </div>
      <PassesStrip session={session} onAction={onAction} />
      {session.fields.slug && <EditorInsights slug={session.fields.slug} />}
      {mendable > 0 && (
        <div className="k-ai-acts">
          <button type="button" className="go" onClick={() => mendDirectives(session)}>
            Fix {mendable} directive{mendable === 1 ? "" : "s"}
          </button>
          <span className="ag-cnt">{mendable} by rule{leftForYou > 0 ? `, ${leftForYou} left for you` : ""}</span>
        </div>
      )}
      {checks.map((check) => (
        <Fragment key={check.id}>
          <button type="button" className={`k-diag ed-diag ${SEVERITY_CLASS[check.severity]}`} disabled={!check.action} onClick={() => onAction(check)}>
            <i />
            <span>
              <b>{check.title}</b>
              {check.detail}
            </span>
            {check.action && <em className={check.action.ai ? "ai" : ""}>{check.action.label}</em>}
          </button>
          {check.more && check.more.length > 0 && (
            <div className="k-ai-acts">
              {check.more.map((button) => (
                <button key={button.label} type="button" disabled={button.ai && !session.aiModel} onClick={() => onAction({ ...check, action: button })}>
                  {button.label}
                </button>
              ))}
            </div>
          )}
        </Fragment>
      ))}
      <BlockUpgrades session={session} />
      <CodeBlocksGroup session={session} />
      <VisualPassCard session={session} onAction={onAction} />
      <SplitCard session={session} />
      {styleCounts && (
        <div className="ed-style" style={{ display: "grid", gap: 6, marginTop: 4 }}>
          <div className="k-rdbar" style={{ "--c": styleTotal ? "var(--warn)" : "var(--grn)" } as CSSProperties}>
            <div className="t">
              <span>Writing style</span>
              <b>{styleTotal ? `${styleTotal} to look at` : "clean"}</b>
            </div>
            <i>
              <SmoothFill percent={styleTotal ? Math.max(8, 100 - styleTotal * 8) : 100} />
            </i>
          </div>
          {STYLE_RULES.filter((rule) => !disabledStyleRules().has(rule.kind)).map((rule) => {
            const count = styleCounts[rule.kind] ?? 0;
            const action = STYLE_ACTION[rule.kind];
            return (
              <div key={rule.kind} className="ed-cat">
                <i style={{ "--c": count ? STYLE_TONE[rule.kind] : "var(--grn)" } as CSSProperties} />
                <span>
                  <b>{rule.label}</b>
                  <small>{rule.hint}</small>
                </span>
                <em>{count}</em>
                {count ? (
                  <button type="button" className="chip sm" onClick={() => (action.fixAll ? editor.storage.grammar.fixAllStyle(rule.kind) : editor.storage.grammar.revealStyle(rule.kind))}>
                    {action.label}
                  </button>
                ) : (
                  <span className="cap">✓ clean</span>
                )}
              </div>
            );
          })}
          {voiceSample && (
            <div className="ed-cat">
              <i style={{ "--c": drift.length ? "var(--vio)" : "var(--grn)" } as CSSProperties} />
              <span>
                <b>Drift from your voice</b>
                <small>{drift.length ? `¶ ${drift[0].paragraph} ${drift[0].message}` : `no paragraph strays from ${usual(voiceSample)}`}</small>
              </span>
              <em>{drift.length}</em>
              {drift.length ? (
                <button type="button" className="chip sm" style={{ "--c": "var(--vio)" } as CSSProperties} onClick={() => runCheckAction(session, { kind: "rewriteToVoice", from: drift[0].from, to: drift[0].to, usualLength: drift[0].usualLength, usualGrade: drift[0].usualGrade }, true, noUi)}>
                  Rewrite it
                </button>
              ) : (
                <span className="cap">✓ clean</span>
              )}
            </div>
          )}
          <div className="ed-cat">
            <i style={{ "--c": modelSentences ? "var(--vio)" : "var(--grn)" } as CSSProperties} />
            <span>
              <b>Whole-post style pass</b>
              <small>{modelSentences ? `asked once: only the ${modelSentences} flagged sentence${modelSentences === 1 ? " is" : "s are"} sent` : "no sentence needs a model"}</small>
            </span>
            <em>{modelSentences}</em>
            {modelSentences ? (
              <button type="button" className="chip sm" onClick={() => void runStylePass(session).catch(session.aiFailed)}>
                Run
              </button>
            ) : (
              <span className="cap">✓ clean</span>
            )}
          </div>
          {stats.grade !== null && (
            <div className="ly-kv" style={{ fontSize: 12.5 }}>
              <div>
                <span>Read at</span>
                <b>grade {Math.round(stats.grade)}</b>
              </div>
              {voiceSample && (
                <div>
                  <span>Your usual</span>
                  <b>grade {Math.round(voiceSample.grade.mean)} ± {Math.max(1, Math.round(voiceSample.grade.spread))}</b>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <div className="ly-kv" style={{ marginTop: 8, fontSize: 12.5 }}>
        <div>
          <span>Words</span>
          <b>{stats.words.toLocaleString()}</b>
        </div>
        <div>
          <span>Reading time</span>
          <b>{stats.readingMinutes} min</b>
        </div>
        <div>
          <span>Links</span>
          <b>
            {stats.links} · {stats.brokenLinks ? `${stats.brokenLinks} broken` : "all reachable"}
          </b>
        </div>
        <div>
          <span>Grammar</span>
          <b style={{ color: !grammarOn ? "var(--dim)" : grammarIssues ? "var(--warn)" : "var(--grn)" }}>
            {!grammarOn ? "off" : grammarIssues === null ? "checking…" : grammarIssues ? `${grammarIssues} to look at` : "clean"}
          </b>
        </div>
      </div>
    </div>
  );
}

/** What each right-panel tab is called, and the glyph it shrinks to in a narrow panel and on the closed panel's rail (Refresh30, M311, M313). */
const TAB_GLYPH: Record<RightTab, string> = { block: "▢", document: "▤", checks: "✓", ai: "✦", start: "✎", tools: "⚒", outline: "☰" };

/** The counts the tabs carry: how many checks are open, and how many assistant proposals wait for an answer. */
export function useTabCounts(session: EditorSession): Record<RightTab, number> {
  const { editor, checks } = session;
  const waiting = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).rewrites.length : 0) }) ?? 0;
  return { block: 0, document: 0, checks: checks.length, ai: waiting, start: 0, tools: 0, outline: 0 };
}

/** The closed (or floating) right panel's rail: the five tabs as icons with their counts; a click opens that tab (Refresh30, M313). */
export function PanelRail({ session }: { session: EditorSession }) {
  const { layout, dispatchLayout } = session;
  const counts = useTabCounts(session);
  return (
    <nav className="ed-rail" data-tile="editor-rail" aria-label="Inspector tabs">
      {rightViews(layout, session.startOpen).map((id, index) => {
        const on = layout.rightOpen && layout.right === id;
        const tab = TABS[id];
        return (
          <button
            key={id}
            type="button"
            data-presence={`panel-${id}`}
            className={`${on ? "on " : ""}${id}`.trim()}
            aria-label={tab.name}
            aria-pressed={on}
            data-tip={`${tab.name}${index < 5 ? ` ⌘⌥${index + 1}` : ""}`}
            onClick={() => void (on ? runAction("editor.togglePanel", { side: "right" }) : runAction("editor.openPanel", { panel: id }))}
          >
            {TAB_GLYPH[id]}
            {counts[id] > 0 && <b>{counts[id]}</b>}
          </button>
        );
      })}
    </nav>
  );
}

/** The right panel: Block, Document, Checks, AI and Tools, one at a time (Editor board, right pane). */
export function RightPanel({
  session,
  width,
  onResize,
  onResizing,
  onCheckAction,
  purposes,
  aiHost,
  wide,
  onToggleWide,
  aiPopped,
  onPopOut,
  onBringBack,
}: {
  session: EditorSession;
  width: number;
  onResize: (side: "left" | "right", width: number | null, final?: boolean) => void;
  onResizing: (on: boolean) => void;
  onCheckAction: (check: Check) => void;
  purposes: PurposeCheck;
  /** The AI tab, drawn once by the workspace. */
  aiHost: HTMLElement;
  /** Whether the panel is at its wide width, and the button that widens it or puts it back. */
  wide: boolean;
  onToggleWide: () => void;
  /** The AI tab is floating over the page; `onPopOut` is missing where it cannot (a phone). */
  aiPopped: boolean;
  onPopOut?: () => void;
  onBringBack: () => void;
}) {
  const { layout, dispatchLayout } = session;
  const counts = useTabCounts(session);
  const viewSource = useViewSources();
  return (
    <section className={`pane r${layout.rightOpen ? "" : " gone"}`} style={{ "--pw": `${width}px` } as CSSProperties} aria-label="Inspector" aria-hidden={!layout.rightOpen}>
      <div className="inner">
        <PanelHeader
          session={session}
          side="right"
          actions={
            <>
              {layout.right === "ai" && onPopOut && !aiPopped && (
                <button type="button" className="x" aria-label="Pop the AI chat out" data-tip="Pop out as a floating panel" onClick={onPopOut}>
                  ⧉
                </button>
              )}
              <button type="button" className="x" aria-pressed={wide} aria-label={wide ? "Narrow the panel" : "Widen the panel"} data-tip={wide ? "Narrow" : "Widen (hides the left panel if the page needs the room)"} onClick={onToggleWide}>
                {wide ? "⤡" : "⤢"}
              </button>
            </>
          }
        >
          <div className="ed-pts" role="tablist" aria-label="Inspector" onKeyDown={onTabListKey}>
            {rightViews(layout, session.startOpen).map((id, index) => {
              const on = layout.right === id;
              const tab = TABS[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-presence={`panel-${id}`}
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  aria-label={tab.name}
                  className={`ed-pt ${id}${on ? " on" : ""}`}
                  data-tip={`${tab.name}${index < 5 ? ` ⌘⌥${index + 1}` : ""}${isMovable(id) ? " · drag to the left panel" : ""}`}
                  onClick={() => void runAction("editor.openPanel", { panel: id })}
                  {...viewSource(id)}
                >
                  <span className="gl" aria-hidden="true">
                    {TAB_GLYPH[id]}
                  </span>
                  <span className="tx">{tab.label}</span>
                  {counts[id] > 0 && <em className={id === "checks" ? "w" : ""}>{counts[id]}</em>}
                </button>
              );
            })}
          </div>
        </PanelHeader>
        <div className="pbody" role="tabpanel">
          {layout.right === "block" && <BlockTab session={session} />}
          {layout.right === "document" && <DocumentTab session={session} />}
          {layout.right === "checks" && <ChecksTab session={session} onAction={onCheckAction} />}
          {layout.right === "ai" && !aiPopped && <AiSlot host={aiHost} />}
          {layout.right === "ai" && aiPopped && (
            <div className="ed-ai-away">
              <p>The AI chat is floating over the page.</p>
              <button type="button" className="k-chip sm" onClick={onBringBack}>
                Bring it back here
              </button>
            </div>
          )}
          {layout.right === "start" && <StartPanel session={session} />}
          {layout.right === "tools" && <ToolsTab session={session} />}
          {layout.right === "outline" && <Outline session={session} check={purposes} />}
        </div>
      </div>
      {layout.rightOpen && <PanelGrip side="right" width={width} onResize={onResize} onResizing={onResizing} />}
    </section>
  );
}
