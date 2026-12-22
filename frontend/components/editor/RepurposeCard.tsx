"use client";

import { useEffect, useState } from "react";
import {
  CHANNELS,
  INSTRUCTIONS,
  devtoArticle,
  linkedInPost,
  newsletterBlurb,
  parseThread,
  sourceFor,
  xThread,
  type Channel,
  type Piece,
} from "../../lib/editor/repurpose";
import { toList } from "../../lib/editor/formState";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";

type Result = { pieces: Piece[]; notes: string[]; whole: string };
type State = { name: "idle" } | { name: "loading" } | { name: "failed" } | { name: "ready"; result: Result };

const copy = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** Saves the text as a Markdown file through the browser, so nothing leaves the page. */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * One post, four channels (Agent board, "Outputs · repurposing"): an X thread, a LinkedIn post and a newsletter blurb written by the
 * model from the post alone, and a Dev.to article made by rule. Each piece shows its count against the channel's limit and what is wrong
 * with it. The link back is added here, and nothing is posted: the owner copies the text.
 */
export function RepurposeCard({ session }: { session: EditorSession }) {
  const { fields, renderer } = session;
  const [channel, setChannel] = useState<Channel>("x");
  const [states, setStates] = useState<Partial<Record<Channel, State>>>({});
  const [round, setRound] = useState(0);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = `${origin}/writing/${fields.slug || "this-post"}`;
  const state: State = states[channel] ?? { name: "idle" };

  const setState = (which: Channel, next: State) => setStates((all) => ({ ...all, [which]: next }));

  useEffect(() => {
    let cancelled = false;
    const markdown = session.markdown();
    const source = sourceFor(fields.title, markdown);
    if (channel === "devto") {
      const { text, notes } = devtoArticle({ title: fields.title, summary: fields.summary, tags: toList(fields.tags), url, plainBody: renderer.plainMarkdown(markdown), origin });
      setState("devto", { name: "ready", result: { pieces: [{ text, count: text.length, limit: 0, problems: [] }], notes, whole: text } });
      return;
    }
    if (states[channel]?.name === "ready" && round === 0) return;
    setState(channel, { name: "loading" });
    session
      .ask(INSTRUCTIONS[channel], source)
      .then((answer) => {
        if (cancelled) return;
        let pieces: Piece[];
        if (channel === "x") pieces = xThread(parseThread(answer), url, source);
        else if (channel === "linkedin") pieces = [linkedInPost(answer, url, source)];
        else pieces = [newsletterBlurb(answer, url, source)];
        if (pieces.length === 0 || pieces.every((piece) => !piece.text.trim())) throw new Error("The AI did not write anything");
        const whole = pieces.map((piece) => piece.text).join("\n\n");
        setState(channel, { name: "ready", result: { pieces, notes: [], whole } });
      })
      .catch((error) => {
        if (cancelled) return;
        session.aiFailed(error);
        setState(channel, { name: "failed" });
      });
    return () => {
      cancelled = true;
    };
    // Starts when a channel is opened for the first time and again on "Write it again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, round]);

  const copied = async (text: string, what: string) => {
    const ok = await copy(text);
    session.notify(ok ? { icon: "✓", tone: "var(--grn)", text: `${what} copied` } : { icon: "!", tone: "var(--warn)", text: "Copy was blocked", detail: "select the text and copy it by hand" });
  };

  const result = state.name === "ready" ? state.result : null;
  const label = CHANNELS.find((item) => item.id === channel)?.label ?? "";
  return (
    <div className="ag-cardx" role="group" aria-label="Repurpose this post">
      <ResultHead title="✦ One post, four channels" line={state.name === "loading" ? `writing for ${label}` : state.name === "ready" ? `${label} is ready` : state.name === "failed" ? "no answer" : `${label} not written yet`} finished={state.name === "failed"}>
        <span className="tp">posts nowhere</span>
      </ResultHead>
      <div className="k-seg mono wide" role="tablist" aria-label="Channel">
        {CHANNELS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={channel === item.id} className={channel === item.id ? "on" : ""} onClick={() => setChannel(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {state.name === "loading" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <Working label={`Writing the ${label} version from the post`} />
        </>
      )}
      {state.name === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}
      {result && (
        <>
          {result.pieces.map((piece, index) => (
            <div key={`${channel}-${index}`} className="ag-out">
              <span className="tx">{piece.text}</span>
              <div className="ft">
                <span className={`ag-cnt${piece.problems.length > 0 ? " bad" : piece.limit ? " ok" : ""}`}>{piece.limit ? `${piece.count} / ${piece.limit}` : `${piece.count} characters`}</span>
                {piece.problems.map((problem) => (
                  <span key={problem} className="ag-cnt bad">
                    {problem}
                  </span>
                ))}
                <span className="sp" />
                <button type="button" onClick={() => void copied(piece.text, label)}>
                  Copy
                </button>
              </div>
            </div>
          ))}
          {result.notes.length > 0 && (
            <ul className="rp-notes">
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          <div className="k-ai-acts">
            {result.pieces.length > 1 && (
              <button className="go" type="button" onClick={() => void copied(result.whole, "The thread")}>
                Copy thread
              </button>
            )}
            <button type="button" onClick={() => download(`${fields.slug || "post"}-${channel}.md`, result.whole)}>
              Download .md
            </button>
            {channel !== "devto" && (
              <button type="button" onClick={() => setRound((n) => n + 1)}>
                Write it again
              </button>
            )}
          </div>
        </>
      )}
      <p className="cap">No credentials for outside sites are stored and nothing here posts. You paste it where you want it.</p>
    </div>
  );
}
