"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { runAction } from "../../lib/actions/registry";
import { PREVIEW_READY, type DraftPreviewMessage } from "../../lib/editor/draftPreview";
import { READER_VIEWS, isPageRead, whereSeen, withView, type FoundProblem, type PageProblem } from "../../lib/editor/readerPass";
import { placeOf } from "../../lib/editor/showPlace";
import { plural } from "../../lib/plural";
import FillBar from "../ui/FillBar";
import { SheetRow } from "./SheetRow";
import { useDraftMessage } from "./useDraftMessage";
import type { EditorSession } from "./useEditorSession";

type State =
  | { phase: "idle" }
  | { phase: "reading"; draft: DraftPreviewMessage; view: number; found: FoundProblem[] }
  | { phase: "done"; found: FoundProblem[] }
  | { phase: "failed" };

/** A page that has not answered by now is not going to. */
const ANSWER_LIMIT_MS = 30_000;

/**
 * The finished post read the way a screen reader and a low-vision reader meet it: the site's own page in a frame of this browser,
 * twice at a phone's width and twice at a desktop's. It reads and changes nothing; each finding goes to its place in the draft.
 */
export function ReaderPass({ session }: { session: EditorSession }) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const draft = useDraftMessage(session, READER_VIEWS[0].theme);
  const { pageAsked, setPageAsked } = session;
  useEffect(() => {
    if (!pageAsked || !draft) return;
    setPageAsked(false);
    setState({ phase: "reading", draft, view: 0, found: [] });
  }, [pageAsked, setPageAsked, draft]);

  if (state.phase === "reading") {
    return (
      <div className="ed-group ed-read">
        <SheetRow name="Accessibility" about={`Reading the page ${whereSeen([READER_VIEWS[state.view]])}`}>
          <button type="button" className="k-btn xs" onClick={() => setState({ phase: "idle" })}>
            Stop
          </button>
        </SheetRow>
        <FillBar kind="edge" fraction={(state.view + 1) / (READER_VIEWS.length + 1)} label="Reading the page" />
        <ReadingFrame
          draft={state.draft}
          view={state.view}
          onRead={(problems) => {
            const found = withView(state.found, READER_VIEWS[state.view], problems);
            setState(state.view + 1 < READER_VIEWS.length ? { ...state, view: state.view + 1, found } : { phase: "done", found });
          }}
          onFail={() => setState({ phase: "failed" })}
        />
      </div>
    );
  }

  const about =
    state.phase === "failed"
      ? "The page did not answer. Nothing was read."
      : state.phase === "done"
        ? state.found.length > 0
          ? "On a phone and a wide screen, in light and dark"
          : "Nothing in the way, in light or dark, on a phone or a wide screen"
        : "Contrast, names and links on the real page, in light and dark";
  return (
    <>
      <div className="ed-group">
        <SheetRow name="Accessibility" about={about} count={state.phase === "done" ? state.found.length : undefined}>
          <button type="button" className="k-btn xs" disabled={!draft} onClick={() => runAction("editor.readPage")}>
            {state.phase === "idle" ? "Read the page" : "Read again"}
          </button>
        </SheetRow>
      </div>
      {state.phase === "done" && state.found.length > 0 && <Findings session={session} found={state.found} />}
    </>
  );
}

function Findings({ session, found }: { session: EditorSession; found: FoundProblem[] }) {
  const kinds = [...new Set(found.map((problem) => problem.title))];
  return (
    <div className="ed-passes" role="group" aria-label={plural(found.length, "accessibility problem")}>
      {kinds.map((title) => {
        const places = found.filter((problem) => problem.title === title);
        return (
          <section key={title} className="ed-issue" style={{ "--c": "var(--warn)" } as CSSProperties}>
            <div className="ed-issue-h">
              <i aria-hidden="true" />
              <b>{title}</b>
              {places.length > 1 && <em>{places.length}</em>}
            </div>
            {places.map((problem) => (
              <Place key={problem.words} session={session} problem={problem} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Place({ session, problem }: { session: EditorSession; problem: FoundProblem }) {
  const place = session.editor ? placeOf(session.editor.state.doc, problem.words) : null;
  const where = [problem.words && `“${problem.words}”`, whereSeen(problem.views)].filter(Boolean).join(" · ") || "Somewhere on the page";
  return (
    <div className="ed-issue-p">
      {place ? (
        <button type="button" onClick={() => runAction("editor.goTo", place)}>
          <span>{where}</span>
          <em>go to</em>
        </button>
      ) : (
        <p>{where}</p>
      )}
    </div>
  );
}

/** The post page itself, behind the editor: it has to be on the screen for the browser to lay it out, and nobody has to see it. */
function ReadingFrame({ draft, view, onRead, onFail }: { draft: DraftPreviewMessage; view: number; onRead: (problems: PageProblem[]) => void; onFail: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const { theme, width } = READER_VIEWS[view];
  const answer = useRef({ onRead, onFail });
  useEffect(() => {
    answer.current = { onRead, onFail };
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: unknown })?.type === PREVIEW_READY) setReady(true);
      if (!isPageRead(event.data) || event.data.round !== view) return;
      if ("failed" in event.data) answer.current.onFail();
      else answer.current.onRead(event.data.problems);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [view]);

  useEffect(() => {
    const late = setTimeout(() => answer.current.onFail(), ANSWER_LIMIT_MS);
    return () => clearTimeout(late);
  }, [view]);

  useEffect(() => {
    const page = frame.current?.contentWindow;
    if (!ready || !page) return;
    page.postMessage({ ...draft, theme }, window.location.origin);
    page.postMessage({ type: "read-page", round: view }, window.location.origin);
  }, [ready, draft, theme, view]);

  return <iframe ref={frame} className="ed-read-page" title="The finished page" src="/draft-preview" tabIndex={-1} aria-hidden="true" inert style={{ width }} />;
}
