"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEditorState } from "@tiptap/react";
import type { Check } from "../../lib/editor/checks";
import { isMovable, rightViews, type RightTab } from "../../lib/editor/layout";
import { onTabListKey } from "../../lib/tabKeys";
import LineIcon from "../ui/LineIcon";
import { AiSlot } from "./AiSlot";
import { BlockTab } from "./BlockTab";
import { ChecksTab } from "./ChecksTab";
import { DocumentTab } from "./DocumentTab";
import { aiSuggestion } from "./extensions/aiSuggestion";
import { Outline } from "./OutlinePanel";
import { PanelGrip } from "./PanelGrip";
import { PanelHeader } from "./PanelHeader";
import { ToolsTab } from "./ToolsTab";
import { usePhoneEditor } from "./usePhoneEditor";
import { StartPanel } from "./startPost/StartPost";
import { useViewSources } from "./ViewDrag";
import type { PurposeCheck } from "./usePurposeCheck";
import type { EditorSession } from "./useEditorSession";
import { runAction } from "../../lib/actions/registry";

/** Each tab's name, and its icon for a panel too narrow for every name (Refresh30, M311). */
const TABS: Record<RightTab, { name: string; icon: ReactNode }> = {
  block: { name: "Block", icon: <path d="M3 5.5h10v5H3zM3 2.5h6M3 13.5h6" /> },
  document: { name: "Document", icon: <path d="M4 2h5.5L12 4.5V14H4zM6.5 7.5h3M6.5 10h3" /> },
  checks: { name: "Checks", icon: <path d="M8 2.2a5.8 5.8 0 1 1 0 11.6A5.8 5.8 0 0 1 8 2.2M5.6 8.2l1.7 1.7 3.2-3.6" /> },
  ai: { name: "AI", icon: <path fill="currentColor" stroke="none" d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" /> },
  tools: { name: "Tools", icon: <path d="M2.5 5h6M12 5h1.5M2.5 11H4M7.5 11h6M10.2 3.3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4M5.7 9.3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4" /> },
  start: { name: "Start a post", icon: <path d="m3 13 .8-3L10.5 3.3l2.2 2.2L6 12.2zM9 4.8 11.2 7" /> },
  outline: { name: "Outline", icon: <path d="M2.5 4h11M5 8h8.5M5 12h8.5" /> },
};

/** The counts the tabs carry: how many checks are open, and how many assistant proposals wait for an answer. */
export function useTabCounts(session: EditorSession): Record<RightTab, number> {
  const { editor, checks } = session;
  const waiting = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).rewrites.length : 0) }) ?? 0;
  return { block: 0, document: 0, checks: checks.length, ai: waiting, start: 0, tools: 0, outline: 0 };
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
  const { layout } = session;
  const counts = useTabCounts(session);
  const viewSource = useViewSources();
  const onPhone = usePhoneEditor();
  return (
    <section className={`pane r${layout.rightOpen ? "" : " gone"}`} style={{ "--pw": `${width}px` } as CSSProperties} aria-label="Inspector" aria-hidden={!layout.rightOpen}>
      <div className="inner" data-chat="">
        <PanelHeader
          session={session}
          side="right"
          actions={
            <>
              {layout.right === "ai" && onPopOut && !aiPopped && (
                <button type="button" className="x" aria-label="Pop the AI chat out" data-tip="Pop out as a floating panel" onClick={onPopOut}>
                  <LineIcon name="out" size={14} />
                </button>
              )}
              <button type="button" className="x" aria-pressed={wide} aria-label={wide ? "Narrow the panel" : "Widen the panel"} data-tip={wide ? "Narrow" : "Widen (hides the left panel if the page needs the room)"} onClick={onToggleWide}>
                <LineIcon name={wide ? "shrink" : "expand"} size={14} />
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
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {tab.icon}
                  </svg>
                  <span className="tx">{tab.name}</span>
                  {counts[id] > 0 && <em className={id === "checks" && session.checks.some((check) => check.severity !== "note") ? "w" : ""}>{counts[id]}</em>}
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
          {/* The phone draws it in its sheet; drawn twice, it would ask each interview question twice. */}
          {layout.right === "start" && !onPhone && <StartPanel session={session} />}
          {layout.right === "tools" && <ToolsTab session={session} />}
          {layout.right === "outline" && <Outline session={session} check={purposes} />}
        </div>
      </div>
      {layout.rightOpen && <PanelGrip side="right" width={width} onResize={onResize} onResizing={onResizing} />}
    </section>
  );
}
