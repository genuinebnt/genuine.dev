"use client";

import { SmoothFill } from "../SmoothFill";
import type { CSSProperties } from "react";
import { toFix, type Check } from "../../lib/editor/checks";
import type { RightTab } from "../../lib/editor/layout";
import { AiTab } from "./AiTab";
import { mendDirectives } from "./aiTasks";
import { BlockTab } from "./BlockTab";
import { DocumentTab } from "./DocumentTab";
import { PanelGrip } from "./PanelGrip";
import { ToolsTab } from "./ToolsTab";
import type { EditorSession } from "./useEditorSession";

const TABS: { id: RightTab; label: string }[] = [
  { id: "block", label: "Block" },
  { id: "document", label: "Document" },
  { id: "checks", label: "Checks" },
  { id: "ai", label: "✦ AI" },
  { id: "tools", label: "Tools" },
];

const SEVERITY_CLASS: Record<Check["severity"], string> = { error: "e", warning: "w", note: "i" };

/** The Checks tab: how ready the document is, each problem with its fix, and its numbers. */
export function ChecksTab({ session, onAction }: { session: EditorSession; onAction: (check: Check) => void }) {
  const { checks, stats, grammarOn, grammarIssues } = session;
  const blocking = toFix(checks);
  const mendable = checks.filter((check) => check.action?.run.kind === "mendDirective").length;
  const notes = checks.length - blocking;
  // Each problem takes a share off a full bar; a clean document is the whole bar, in green.
  const ready = Math.max(8, 100 - blocking * 14 - notes * 4);
  const tone = blocking ? "var(--warn)" : "var(--grn)";
  const summary =
    checks.length === 0
      ? "all clear"
      : [blocking && `${blocking} to fix`, notes && `${notes} note${notes === 1 ? "" : "s"}`].filter(Boolean).join(" · ");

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
      {mendable > 0 && (
        <div className="k-ai-acts">
          <button type="button" className="go" onClick={() => mendDirectives(session)}>
            Fix {mendable} directive{mendable === 1 ? "" : "s"}
          </button>
          <span className="ag-cnt">by rule first; what is left goes to the assistant or to you</span>
        </div>
      )}
      {checks.map((check) => (
        <button key={check.id} type="button" className={`k-diag ed-diag ${SEVERITY_CLASS[check.severity]}`} disabled={!check.action} onClick={() => onAction(check)}>
          <i />
          <span>
            <b>{check.title}</b>
            {check.detail}
          </span>
          {check.action && <em className={check.action.ai ? "ai" : ""}>{check.action.label}</em>}
        </button>
      ))}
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

/** The right panel: Block, Document, Checks, AI and Tools, one at a time (Editor board, right pane). */
export function RightPanel({ session, width, onResize, onResizing, onCheckAction }: { session: EditorSession; width: number; onResize: (side: "left" | "right", width: number | null, final?: boolean) => void; onResizing: (on: boolean) => void; onCheckAction: (check: Check) => void }) {
  const { layout, dispatchLayout, checks } = session;
  const problems = checks.length;
  return (
    <section className={`pane r${layout.rightOpen ? "" : " gone"}`} style={{ "--pw": `${width}px` } as CSSProperties} aria-label="Inspector" aria-hidden={!layout.rightOpen}>
      <div className="inner">
        <div className="tabs" role="tablist" style={{ padding: "0 14px", gap: 14 }}>
          {TABS.map((tab) => {
            const on = layout.right === tab.id;
            const violet = tab.id === "ai" || tab.id === "tools";
            const colour = violet ? "var(--vio)" : "var(--acc)";
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={on ? "on" : ""}
                style={{ color: violet ? "var(--vio)" : undefined, borderColor: on ? colour : undefined }}
                onClick={() => dispatchLayout({ type: "openRight", tab: tab.id })}
              >
                {tab.label}
                {tab.id === "checks" && problems > 0 && (
                  <span className="hd-n" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}>
                    {problems}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="pbody" role="tabpanel">
          {layout.right === "block" && <BlockTab session={session} />}
          {layout.right === "document" && <DocumentTab session={session} />}
          {layout.right === "checks" && <ChecksTab session={session} onAction={onCheckAction} />}
          {layout.right === "ai" && <AiTab session={session} />}
          {layout.right === "tools" && <ToolsTab session={session} />}
        </div>
      </div>
      {layout.rightOpen && <PanelGrip side="right" width={width} onResize={onResize} onResizing={onResizing} />}
    </section>
  );
}
