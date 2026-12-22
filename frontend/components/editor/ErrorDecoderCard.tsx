"use client";

import { useRef, useState, type CSSProperties } from "react";
import { areaProps } from "@/lib/fieldKinds";
import { fixErrorInstruction, unquotedClaims } from "../../lib/editor/codeActions";
import { ERROR_INSTRUCTION, errorMaterial } from "../../lib/editor/codeExplain";
import { runnerErrorAt } from "./blockAssist";
import { useHeldRange } from "./useHeldRange";
import { useInsertAt } from "./useInsertAt";
import { ResultHead } from "./ResultHead";
import type { CodeContext, EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";

type Phase = { name: "paste" } | { name: "loading" } | { name: "ready"; explanation: string; unquoted: string[] } | { name: "failed" };

/** The end of a compiler's output, where the cause is. */
const errorTail = (error: string) => error.trim().split("\n").slice(-4).join("\n");

/**
 * Error decoder (board "Editor · tool results"): paste a compiler or runtime error (or take the one the page's Run button last
 * reported for this block) and read what it means for this code. "Fix the code" hands the error to the same diff card the
 * tooltip's "Fix this error" uses, so the fix is a W1 diff to accept or reject.
 */
export function ErrorDecoderCard({ session, code, onClose }: { session: EditorSession; code: CodeContext; onClose: () => void }) {
  const reported = runnerErrorAt(session, code.block.from + 1);
  const [error, setError] = useState(reported ? errorTail(reported) : "");
  const [phase, setPhase] = useState<Phase>({ name: "paste" });
  const insert = useInsertAt(session, code.after);
  const block = useHeldRange(session.editor, code.block.from, code.block.to);
  const reportedFailure = useRef(false);

  const explain = async () => {
    setPhase({ name: "loading" });
    try {
      const answer = await session.ask(ERROR_INSTRUCTION, errorMaterial(code.source, error), { before: "", after: "" });
      setPhase({ name: "ready", explanation: answer, unquoted: unquotedClaims(answer, code.source) });
    } catch (failure) {
      if (!reportedFailure.current) {
        reportedFailure.current = true;
        session.aiFailed(failure);
      }
      setPhase({ name: "failed" });
    }
  };

  const fix = () => {
    void session.composer.run(fixErrorInstruction(error), { mode: "replace", from: block().from, to: block().to });
    onClose();
  };

  return (
    <div className="ag-cardx" role="group" aria-label="Error decoder">
      <ResultHead title="✦ Error decoder" line={{ paste: "waiting for the error", loading: "reading", ready: "explained", failed: "no answer" }[phase.name]}>
        {reported && phase.name === "paste" && error === errorTail(reported) && (
          <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>
            from the last run
          </span>
        )}
      </ResultHead>
      {(phase.name === "paste" || phase.name === "failed") && (
        <>
          <textarea
            {...areaProps("code")}
            className="k-inp"
            rows={4}
            placeholder="Paste the compiler or runtime error"
            aria-label="The error"
            value={error}
            onChange={(event) => setError(event.target.value)}
          />
          {phase.name === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}
        </>
      )}
      {phase.name === "loading" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <Working label="Reading the error against the code" />
        </>
      )}
      {phase.name === "ready" && (
        <>
          <div className="ea-q">{phase.explanation}</div>
          {phase.unquoted.length > 0 && <div className="issue">Quoted but not in your code: {phase.unquoted.join(", ")}</div>}
        </>
      )}
      <div className="k-ai-acts">
        {phase.name !== "ready" && phase.name !== "loading" && (
          <button className="go" type="button" disabled={!error.trim()} onClick={() => void explain()}>
            Explain it
          </button>
        )}
        {phase.name === "ready" && (
          <>
            <button className="go" type="button" onClick={fix}>
              Fix the code
            </button>
            <button
              type="button"
              onClick={() => {
                if (insert(phase.explanation)) onClose();
              }}
            >
              Insert the explanation
            </button>
            <button type="button" onClick={() => setPhase({ name: "paste" })}>
              Change the error
            </button>
          </>
        )}
      </div>
    </div>
  );
}
