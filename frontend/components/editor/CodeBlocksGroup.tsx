"use client";

import { useState, type CSSProperties } from "react";
import type { CodeTarget } from "../../lib/editor/codeBlocks";
import { MAX_FIX_ROUNDS, canFix, describeOutcome, diffLines, type CodeOutcome, type LineChange } from "../../lib/editor/codeResults";
import type { CodeBlocks, CodeEntry, CodeFix } from "./useCodeBlocks";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";

/** Lines of unchanged code kept around a change in a fix's diff. */
const DIFF_CONTEXT = 1;

/**
 * "Code blocks" in the Checks tab (Editor assist board 8 and 9): each runnable block with what testing it found, a button
 * that tests them all, and the fix loop for one that fails. It appears when the draft has any code at all, says so when
 * none of it is marked "Readers can run it", and stays off with the reason when the site has no sandbox.
 */
export function CodeBlocksGroup({ session }: { session: EditorSession }) {
  const { codeBlocks, editor, aiModel } = session;
  const { hasCode, targets, results, status, testing, fix } = codeBlocks;
  const [shown, setShown] = useState<number | null>(null);
  if (!hasCode) return null;

  const off = status !== null && !status.available;
  const goTo = (target: CodeTarget) => editor.chain().focus().setTextSelection(Math.min(target.pos + 1, editor.state.doc.content.size)).scrollIntoView().run();

  return (
    <div className="ed-codes" role="group" aria-label="Code blocks">
      <div className="ed-codes-head">
        <b>Code blocks</b>
        <span className="cap">{targets.length}</span>
        <span className="sp" />
        {testing ? (
          <button type="button" className="chip sm" onClick={codeBlocks.stopTesting}>
            Stop
          </button>
        ) : (
          <button type="button" className="chip sm" style={{ "--c": "var(--vio)" } as CSSProperties} disabled={off || targets.length === 0 || status === null} onClick={() => void codeBlocks.testAll()}>
            ▶ Test all blocks
          </button>
        )}
      </div>
      {off && <p className="sub ed-codes-note">{status.reason ?? "Running code isn’t set up on this site."}</p>}
      {targets.length === 0 ? (
        <p className="sub">No block in this draft is marked “Readers can run it”. Mark one in the Block tab and it shows here.</p>
      ) : (
        <div className="ag-tbl">
          {targets.map((target) => {
            const entry = results[target.index];
            const look = lookOf(entry);
            const outcome = entry?.outcome ?? null;
            const open = shown === target.index && outcome !== null;
            return (
              <div key={target.index} className="ed-codes-row">
                <div className="ag-ln">
                  <span className={`ag-sv ${look.dot}`} aria-hidden="true" />
                  <span>
                    <b>{target.label}</b>
                    <small>{look.line}</small>
                  </span>
                  <span className="ed-codes-acts">
                    {look.chip && <span className={`ag-cnt${look.chip === "pass" ? " ok" : ""}`}>{look.chip}</span>}
                    {outcome && canFix(outcome) && !target.project && outcome.status === "failed" && (
                      <button type="button" className="k-btn xs go" disabled={!aiModel || fix?.phase === "working"} onClick={() => void codeBlocks.startFix(target)}>
                        Fix
                      </button>
                    )}
                    {outcome && outcome.runs.length > 0 && (
                      <button type="button" className="k-btn xs" aria-expanded={open} onClick={() => setShown(open ? null : target.index)}>
                        {outcome.status === "flaky" ? "Show both" : "Output"}
                      </button>
                    )}
                    <button type="button" className="k-btn xs" onClick={() => goTo(target)}>
                      Go to
                    </button>
                  </span>
                </div>
                {open && outcome && <RunOutput outcome={outcome} />}
              </div>
            );
          })}
        </div>
      )}
      {fix && <FixCard fix={fix} codeBlocks={codeBlocks} target={targets.find((one) => one.index === fix.block) ?? null} />}
    </div>
  );
}

function lookOf(entry: CodeEntry | undefined) {
  if (!entry) return { dot: "i" as const, line: "not tested yet", chip: null };
  if (entry.phase === "queued") return { dot: "i" as const, line: "waiting for a free sandbox slot", chip: "queued" };
  if (entry.phase === "running" || !entry.outcome) return { dot: "i" as const, line: "running…", chip: null };
  return describeOutcome(entry.outcome);
}

/** What the block printed: both runs side by side for a flaky block, otherwise the first run's error and output. */
function RunOutput({ outcome }: { outcome: CodeOutcome }) {
  const runs = outcome.status === "flaky" ? outcome.runs : outcome.runs.slice(0, 1);
  return (
    <div className="ed-run-out">
      {runs.map((run, index) => (
        <div key={index}>
          {runs.length > 1 && <span className="cap">Run {index + 1}</span>}
          <pre>{[run.stderr.trim(), run.stdout.trim()].filter(Boolean).join("\n") || "(no output)"}</pre>
        </div>
      ))}
    </div>
  );
}

/** Only the changed lines and one line around each, with “…” for the stretches left out. */
function visibleChanges(changes: LineChange[]): (LineChange | "gap")[] {
  const near = changes.map((_, at) => changes.slice(Math.max(0, at - DIFF_CONTEXT), at + DIFF_CONTEXT + 1).some((change) => change.op !== "keep"));
  const shown: (LineChange | "gap")[] = [];
  changes.forEach((change, at) => {
    if (near[at]) shown.push(change);
    else if (shown[shown.length - 1] !== "gap") shown.push("gap");
  });
  return shown;
}

function FixCard({ fix, codeBlocks, target }: { fix: CodeFix; codeBlocks: CodeBlocks; target: CodeTarget | null }) {
  const [attempt, setAttempt] = useState(false);
  const last = fix.last;
  const passes = last?.state === "passes";
  const already = last?.state === "already_passes";
  const exhausted = fix.phase === "done" && last?.state === "still_failing";
  const chip =
    fix.phase === "working"
      ? { text: "working", tone: "var(--vio)" }
      : fix.phase === "failed"
        ? { text: "failed", tone: "var(--bad)" }
        : passes
          ? { text: "passes now", tone: "var(--grn)" }
          : already
            ? { text: "passes already", tone: "var(--grn)" }
            : { text: "still failing", tone: "var(--warn)" };
  const diff = last ? visibleChanges(diffLines(fix.original, last.code)) : [];
  const showDiff = passes || (exhausted && attempt);

  return (
    <div className="ag-cardx" role="group" aria-label="Fix a failing block">
      <div className="ph">
        <span>✦ Fix · round {Math.min(fix.round, MAX_FIX_ROUNDS)} of {MAX_FIX_ROUNDS}</span>
        <span className="sp" />
        <span className="tp" style={{ "--c": chip.tone } as CSSProperties}>
          {chip.text}
        </span>
      </div>
      {fix.phase === "working" && (
        <>
          <Working label={`${fix.last?.failure ? `Round ${fix.round - 1} still failed. ` : ""}Asking for a corrected block and running it in the sandbox`} />
          <div className="bar" aria-hidden="true">
            <u />
          </div>
        </>
      )}
      {fix.phase === "failed" && (
        <p className="issue" role="alert">
          {fix.error}
        </p>
      )}
      {passes && <p className="sub">Round {last.round} ran clean. The diff below is the change to your block; nothing is applied until you accept.</p>}
      {already && <p className="sub">This block passes as it stands now, so there is nothing to fix.</p>}
      {exhausted && <p className="sub">Three rounds did not make it pass. The closest attempt is below with the last error; nothing was applied.</p>}
      {showDiff && (
        <pre className="ed-code-diff">
          {diff.map((change, at) =>
            change === "gap" ? (
              <span key={at} className="gap">
                …
              </span>
            ) : (
              <span key={at} className={change.op}>
                {change.op === "del" ? "- " : change.op === "ins" ? "+ " : "  "}
                {change.text}
              </span>
            ),
          )}
        </pre>
      )}
      {showDiff && exhausted && last?.failure && <pre className="ed-run-out-text">{last.failure}</pre>}
      <div className="k-ai-acts">
        {fix.phase === "working" && (
          <button type="button" onClick={codeBlocks.stopFix}>
            Stop
          </button>
        )}
        {passes && (
          <>
            <button type="button" className="go" disabled={!target} onClick={codeBlocks.acceptFix}>
              Accept
            </button>
            <button type="button" onClick={codeBlocks.closeFix}>
              Reject
            </button>
          </>
        )}
        {exhausted && (
          <>
            <button type="button" onClick={() => setAttempt(!attempt)}>
              {attempt ? "Hide the attempt" : "Show the attempt"}
            </button>
            <button type="button" onClick={codeBlocks.closeFix}>
              Close
            </button>
          </>
        )}
        {(already || fix.phase === "failed") && (
          <>
            {fix.phase === "failed" && target && (
              <button type="button" className="go" onClick={() => void codeBlocks.startFix(target)}>
                Try again
              </button>
            )}
            <button type="button" onClick={codeBlocks.closeFix}>
              Close
            </button>
          </>
        )}
      </div>
    </div>
  );
}
