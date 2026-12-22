"use client";

import type { CSSProperties } from "react";
import type { ReviewReader } from "../../lib/admin/client";
import { COST_WORD, STAGE_TOOLS, STAGES, type Stage, type StageTool } from "../../lib/editor/stages";
import { READERS } from "./ReviewCard";

/** How many tools stay in sight once there are results to read. */
const SHOWN_WITH_RESULTS = 2;

/** One tool: what it is, what it does and what it costs. The Tools tab's rows look the same. */
function ToolRow({ tool, off, open, onPress }: { tool: StageTool; off: boolean; open?: boolean; onPress: () => void }) {
  return (
    <button type="button" className="ed-tool" disabled={off} aria-expanded={open} onClick={onPress}>
      <i aria-hidden="true" style={{ "--c": tool.tone } as CSSProperties}>
        {tool.icon}
      </i>
      <span>
        <b>{tool.label}</b>
        <small>{tool.hint}</small>
      </span>
      <em>{COST_WORD[tool.cost]}</em>
    </button>
  );
}

/**
 * The tools that work on the whole post, one stage at a time (EditorRoom.dc.html section 2). With results on screen only the
 * first two show, until the author asks for the rest.
 */
export function AiStages({
  stage,
  tools,
  short,
  readAs,
  blocked,
  onStage,
  onAll,
  onReadAs,
  onRun,
}: {
  stage: Stage;
  tools: StageTool[];
  /** Results are on screen and the author has not asked for every tool. */
  short: boolean;
  readAs: boolean;
  blocked: (tool: StageTool) => boolean;
  onStage: (stage: Stage) => void;
  onAll: () => void;
  onReadAs: (reader: ReviewReader) => void;
  onRun: (tool: StageTool) => void;
}) {
  const now = STAGES.find((one) => one.id === stage) ?? STAGES[0];
  const shown = short ? tools.slice(0, SHOWN_WITH_RESULTS) : tools;
  const rest = tools.length - shown.length;
  return (
    <div className="ed-stages">
      <div className="k-seg mono wide" role="tablist" aria-label="What you are doing" style={{ "--c": "var(--vio)" } as CSSProperties}>
        {STAGES.map((one) => (
          <button key={one.id} type="button" role="tab" aria-selected={one.id === stage} className={one.id === stage ? "on" : ""} onClick={() => onStage(one.id)}>
            {one.label}
          </button>
        ))}
      </div>
      {!short && <span className="cap">{now.doing}</span>}
      {shown.map((tool) => (
        <div key={tool.id} className="ed-stage-t">
          <ToolRow tool={tool} off={blocked(tool)} open={tool.id === "read-as" ? readAs : undefined} onPress={() => onRun(tool)} />
          {tool.id === "read-as" && readAs && (
            <div className="chips" role="group" aria-label="Read the draft as">
              {(Object.keys(READERS) as ReviewReader[]).map((reader) => (
                <button key={reader} type="button" className="k-chip sm" style={{ "--c": "var(--vio)" } as CSSProperties} disabled={blocked(tool)} onClick={() => onReadAs(reader)}>
                  {READERS[reader].chip}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      {rest > 0 && (
        <button type="button" className="ed-more" onClick={onAll}>
          {rest} more {now.more}
        </button>
      )}
    </div>
  );
}

/** The stage's tools that make sense for this post: a post outside a series has no series to be checked against. */
export const toolsOf = (stage: Stage, inSeries: boolean): StageTool[] => STAGE_TOOLS[stage].filter((tool) => tool.id !== "series-continuity" || inSeries);
