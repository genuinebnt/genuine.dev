"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  COMMAND_INSTRUCTION,
  COMPLEXITY_INSTRUCTION,
  REGEX_INSTRUCTION,
  checkCommand,
  checkComplexity,
  commandMarkdown,
  parseRegexSelection,
  readRegexAnswer,
  regexMarkdown,
  runExamples,
  settleExamples,
} from "../../lib/editor/codeExplain";
import { useInsertAt } from "./useInsertAt";
import { ResultHead } from "./ResultHead";
import type { CodeContext, EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";

export type ExplainMode = "command" | "regex" | "complexity";

/** What a finished run shows: the tag that says how it was checked, the body, the Markdown to insert, and what was left out. */
type Outcome = { tag: string; tone: string; body: ReactNode; markdown: string; notes: string[] } | { unusable: string };

const TITLE: Record<ExplainMode, string> = { command: "Explain the command", regex: "Explain the expression", complexity: "Complexity note" };
const WAITING: Record<ExplainMode, string> = { command: "Reading the command", regex: "Reading the expression", complexity: "Reading the code" };
/** Languages whose regular expressions differ from JavaScript's enough to say so; plain text and regex blocks carry no such claim. */
const OTHER_FLAVOUR = /^(rust|rs|python|py|go|java|kotlin|c|cpp|csharp|cs|php|ruby|rb|perl|swift|scala)$/i;

const asked = (session: EditorSession, instruction: string, source: string) => session.ask(instruction, source, { before: "", after: "" });

/** One part of a command or expression with what it means, in the board's two-column list. */
const partsView = (parts: { text: string; meaning: string }[]) => (
  <div className="ea-md">
    {parts.map((part, index) => (
      <PartRow key={index} part={part} />
    ))}
  </div>
);

function PartRow({ part }: { part: { text: string; meaning: string } }) {
  return (
    <>
      <b className="code">{part.text}</b>
      <span>{part.meaning}</span>
    </>
  );
}

async function explainCommand(session: EditorSession, code: CodeContext): Promise<Outcome> {
  const checked = checkCommand(await asked(session, COMMAND_INSTRUCTION, code.source), code.source);
  if (!checked) return { unusable: "Nothing in the answer was quoted from the command. Nothing was changed." };
  const notes = [
    checked.dropped > 0 ? `${checked.dropped} part${checked.dropped === 1 ? "" : "s"} quoted something that is not in the command and ${checked.dropped === 1 ? "was" : "were"} left out` : "",
    checked.unexplained.length > 0 ? `not explained: ${checked.unexplained.join(", ")}` : "",
  ].filter(Boolean);
  return { tag: "quoted from the command", tone: "var(--grn)", body: partsView(checked.parts), markdown: commandMarkdown(checked.parts), notes };
}

async function explainRegex(session: EditorSession, code: CodeContext): Promise<Outcome> {
  const pattern = parseRegexSelection(code.source);
  if ("error" in pattern) return { unusable: `This is not a regular expression JavaScript can read: ${pattern.error}.` };
  const claims = readRegexAnswer(await asked(session, REGEX_INSTRUCTION, code.source), pattern.source);
  if (!claims) return { unusable: "Nothing in the answer was quoted from the expression. Nothing was changed." };
  const settled = settleExamples(claims, {
    matches: runExamples(pattern.source, pattern.flags, claims.matches),
    nonMatches: runExamples(pattern.source, pattern.flags, claims.nonMatches),
  });
  const otherFlavour = code.language !== null && OTHER_FLAVOUR.test(code.language);
  const body = (
    <>
      {partsView(settled.parts)}
      <div className="ea-list">
        <ul>
          {settled.confirmed.map((example) => (
            <li key={example.text}>
              <code>{example.text}</code> {example.matches ? "matches" : "does not match"} ✓
            </li>
          ))}
          {settled.wrong.map((example) => (
            <li key={example.text} style={{ color: "var(--bad)" }}>
              <code>{example.text}</code> was claimed to {example.claimed === "match" ? "match: it does not" : "not match: it does"}. Dropped.
            </li>
          ))}
        </ul>
      </div>
    </>
  );
  const notes = [
    settled.droppedParts > 0 ? `${settled.droppedParts} part${settled.droppedParts === 1 ? "" : "s"} quoted something that is not in the expression and ${settled.droppedParts === 1 ? "was" : "were"} left out` : "",
    otherFlavour ? `examples are run with JavaScript’s RegExp; ${code.language} can differ in lookaround, named groups and flags` : "",
  ].filter(Boolean);
  return { tag: "examples run", tone: "var(--grn)", body, markdown: regexMarkdown(settled), notes };
}

async function explainComplexity(session: EditorSession, code: CodeContext): Promise<Outcome> {
  const checked = checkComplexity(await asked(session, COMPLEXITY_INSTRUCTION, code.source), code.source);
  if (!checked) return { unusable: "The answer was not a time and space complexity. Nothing was changed." };
  const notes = checked.unquoted.length > 0 ? [`quoted but not in your code: ${checked.unquoted.join(", ")}`] : [];
  return { tag: "model estimate", tone: "var(--warn)", body: <div className="ea-q">{checked.note.note}</div>, markdown: checked.note.note, notes };
}

const RUN = { command: explainCommand, regex: explainRegex, complexity: explainComplexity } as const;

/**
 * The three explaining tools (board "Editor · tool results": Regex explainer, Complexity note, and the command's own list). The model
 * answers in JSON, and what it says is checked before it is shown: quotes must be in the selection, a regular expression's examples
 * are run, and a complexity note is always an estimate. Insert puts it after the block.
 */
export function CodeExplainCard({ session, mode, code, onClose }: { session: EditorSession; mode: ExplainMode; code: CodeContext; onClose: () => void }) {
  const [outcome, setOutcome] = useState<Outcome | "loading" | "failed">("loading");
  const [round, setRound] = useState(0);
  const insert = useInsertAt(session, code.after);
  const reported = useRef(false);

  useEffect(() => {
    let current = true;
    setOutcome("loading");
    RUN[mode](session, code).then(
      (result) => current && setOutcome(result),
      (error) => {
        if (!current) return;
        if (!reported.current) {
          reported.current = true;
          session.aiFailed(error);
        }
        setOutcome("failed");
      },
    );
    return () => {
      current = false;
    };
    // Starts when the card opens and again on "Try again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const ready = typeof outcome === "object" && "tag" in outcome ? outcome : null;

  return (
    <div className="ag-cardx" role="group" aria-label={TITLE[mode]}>
      <ResultHead title={`✦ ${TITLE[mode]}`} line={outcome === "loading" ? "reading" : ready ? "ready to insert" : "no answer"} finished={outcome === "failed"}>
        {ready && (
          <span className="tp" style={{ "--c": ready.tone } as CSSProperties}>
            {ready.tag}
          </span>
        )}
      </ResultHead>
      {outcome === "loading" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <Working label={WAITING[mode]} />
        </>
      )}
      {outcome === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}
      {typeof outcome === "object" && "unusable" in outcome && <div className="issue">{outcome.unusable}</div>}
      {ready && (
        <>
          {ready.body}
          {ready.notes.length > 0 && <p className="sub">{ready.notes.join(" · ")}</p>}
        </>
      )}
      <div className="k-ai-acts">
        {ready && (
          <button
            className="go"
            type="button"
            onClick={() => {
              if (insert(ready.markdown)) onClose();
            }}
          >
            Insert after the block
          </button>
        )}
        {outcome !== "loading" && (
          <button type="button" onClick={() => setRound((n) => n + 1)}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

