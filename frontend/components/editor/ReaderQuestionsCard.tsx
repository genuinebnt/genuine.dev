"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useState } from "react";
import { dismissKey, phraseInstruction, phrasingTrue, questionInstruction, questionKind, questionSections, readQuestions, type ReaderQuestion } from "../../lib/editor/readerQuestions";
import { insertBlocks } from "./aiTasks";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";
import { failureWords } from "../../lib/failureWords";
import { plural } from "../../lib/plural";
import ErrorNote from "../ui/ErrorNote";

type Phase = { phase: "idle" } | { phase: "asking" } | { phase: "listed"; questions: ReaderQuestion[]; none: boolean } | { phase: "failed"; message: string };
type Phrased = { text: string; line: string; checked: boolean };

const read = (key: string): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
};
const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, JSON.stringify([...read(key).add(value)]));
  } catch {
    // Storage blocked: the question comes back next time.
  }
};

/**
 * Questions a cold reader would ask (board A4, N13): the assistant asks, you answer in a line, and your answer becomes a
 * sentence only when you press it: the sentence is shown with your own line quoted and goes in after the section on your word.
 * Reader personas flag a gap; this one hands the gap back to the only person who can fill it.
 */
export function ReaderQuestionsCard({ session }: { session: EditorSession }) {
  const { editor, tab } = session;
  const [state, setState] = useState<Phase>({ phase: "idle" });
  const [lines, setLines] = useState<Record<string, string>>({});
  const [phrased, setPhrased] = useState<Record<string, Phrased | "working">>({});
  const dismissedKey = `reader-q-dismissed:${tab}`;
  const neverKey = "reader-q-never";
  const sectionCount = editor ? questionSections(editor.state.doc).length : 0;

  const ask = async () => {
    if (!editor) return;
    const now = questionSections(editor.state.doc);
    if (now.length === 0) {
      setState({ phase: "listed", questions: [], none: true });
      return;
    }
    setState({ phase: "asking" });
    try {
      const answer = await session.ask(questionInstruction(), JSON.stringify(now.map(({ id, heading, text }) => ({ id, heading, text }))), { before: "", after: "" });
      const { questions, unreadable } = readQuestions(answer, now, { dismissed: read(dismissedKey), neverKinds: read(neverKey) });
      if (unreadable) throw new Error("The answer was not a list of questions. Try again.");
      setState({ phase: "listed", questions, none: false });
    } catch (error) {
      session.aiFailed(error);
      setState({ phase: "failed", message: failureWords(error, "The assistant could not answer.") });
    }
  };

  const drop = (question: ReaderQuestion) => setState((now) => (now.phase === "listed" ? { ...now, questions: now.questions.filter((other) => other.id !== question.id) } : now));
  const dismiss = (question: ReaderQuestion, never: boolean) => {
    remember(dismissedKey, dismissKey(question.question));
    if (never) remember(neverKey, questionKind(question.question));
    drop(question);
  };

  const makeText = async (question: ReaderQuestion) => {
    const line = (lines[question.id] ?? "").trim();
    if (!line) return;
    setPhrased((now) => ({ ...now, [question.id]: "working" }));
    try {
      const text = (await session.ask(phraseInstruction(question.question, line), line, { before: "", after: "" })).trim();
      const checked = phrasingTrue(line, text);
      setPhrased((now) => ({ ...now, [question.id]: { text: checked ? text : line, line, checked } }));
    } catch (error) {
      session.aiFailed(error);
      setPhrased((now) => {
        const { [question.id]: _gone, ...rest } = now;
        return rest;
      });
    }
  };

  const insert = (question: ReaderQuestion, text: string) => {
    if (!editor) return;
    // The section may have moved while the author answered; its end is looked up again by heading.
    const at = questionSections(editor.state.doc).find((section) => section.heading === question.heading)?.end ?? null;
    if (at === null) {
      session.notify({ icon: "alert", tone: "var(--warn)", text: "That section has changed", detail: "ask again to place the answer" });
      return;
    }
    insertBlocks(session, at, text);
    drop(question);
  };

  return (
    <div className="ag-cardx" role="group" aria-label="Reader questions" data-tile="reader-questions">
      <ResultHead title="✦ Reader questions" line={state.phase === "asking" ? "reading" : state.phase === "listed" ? plural(state.questions.length, "question") : state.phase === "failed" ? state.message : "not asked yet"} finished={state.phase === "listed" && state.questions.length === 0}>
        <span className="cap">{plural(sectionCount, "section")} to ask about</span>
      </ResultHead>
      {state.phase === "idle" && (
        <p className="sub">What a reader meeting each section cold would ask. You answer in a line; the text stays yours. Up to five questions a run, and none the post already answers.</p>
      )}
      {state.phase === "asking" && <Working label="Reading the post as a newcomer" />}
      {state.phase === "failed" && <ErrorNote>{state.message}</ErrorNote>}
      {state.phase === "listed" && state.questions.length === 0 && <p className="sub">{state.none ? "No section is long enough to ask about yet." : "Nothing a cold reader would stop on, or you have dismissed what there was."}</p>}
      {state.phase === "listed" &&
        state.questions.map((question) => {
          const made = phrased[question.id];
          return (
            <div key={question.id} className="ab-card">
              <div className="ab-row">
                <span className="ab-k a">§ {question.heading}</span>
              </div>
              <b>{question.question}</b>
              {made && made !== "working" ? (
                <>
                  <p>{made.text}</p>
                  <p className="ab-m">your line: “{made.line}”{made.checked ? "" : " (the assistant added a figure you did not give, so your line stands as written)"}</p>
                  <div className="ab-btns">
                    <button type="button" className="ab-btn pri sm" onClick={() => insert(question, made.text)}>
                      Insert after the section
                    </button>
                    <button type="button" className="ab-btn sm ghost" onClick={() => setPhrased((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== question.id)))}>
                      Change my answer
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <textarea
                    className="k-inp"
                    rows={2}
                    aria-label={`Your answer to: ${question.question}`}
                    placeholder="Your answer, in a line"
                    value={lines[question.id] ?? ""}
                    onChange={(event) => setLines((now) => ({ ...now, [question.id]: event.target.value }))}
                    {...areaProps("text")}
                  />
                  {made === "working" && <Working label="Turning your line into text" />}
                  <div className="ab-btns">
                    <button type="button" className="ab-btn pri sm" disabled={made === "working" || !(lines[question.id] ?? "").trim()} onClick={() => void makeText(question)}>
                      {made === "working" ? "Writing…" : "Make it text"}
                    </button>
                    <button type="button" className="ab-btn sm ghost" onClick={() => dismiss(question, false)}>
                      Dismiss
                    </button>
                    <button type="button" className="ab-btn sm ghost" onClick={() => dismiss(question, true)}>
                      Never ask this kind
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      <div className="k-ai-acts">
        <button type="button" className="go" disabled={state.phase === "asking" || !session.aiModel} onClick={() => void ask()}>
          {state.phase === "asking" ? "Reading as a newcomer…" : state.phase === "idle" ? "Ask me" : "Ask again"}
        </button>
      </div>
    </div>
  );
}
