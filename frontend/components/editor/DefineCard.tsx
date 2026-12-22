"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { adminAddTerm } from "../../lib/admin/client";
import { termForSelection, type GlossaryTerm } from "../../lib/glossary";
import { glossaryEntries } from "../../lib/editor/glossaryTerms";
import type { EditorSession } from "./useEditorSession";

type State = { phase: "looking" } | { phase: "existing"; entry: GlossaryTerm } | { phase: "written"; definition: string } | { phase: "added" } | { phase: "failed" };

const unquote = (text: string) => text.replace(/^["'“”]+|["'“”]+$/g, "").trim();

/**
 * Define this term (board "tool results"): the glossary is looked at first and an existing entry is shown, not rewritten.
 * Only a term the glossary lacks gets a definition, the draft's own sentence when it has one (`definition`) and else the
 * model's, and it becomes a glossary entry or an aside after the paragraph, on the author's press.
 */
export function DefineCard({ session, term, after, definition: fromDraft, onClose }: { session: EditorSession; term: string; after: number; definition?: string; onClose: () => void }) {
  const [state, setState] = useState<State>({ phase: "looking" });
  const reported = useRef(false);

  useEffect(() => {
    let cancelled = false;
    glossaryEntries()
      .then(async (entries) => {
        const entry = termForSelection(entries, term);
        if (entry) return { phase: "existing", entry } as State;
        if (fromDraft) return { phase: "written", definition: fromDraft } as State;
        const answer = await session.ask(
          `Write a one or two sentence definition of “${term}” as this post uses it, in plain prose with no Markdown and no quotes. Define only what the draft and the site already say it means.`,
          term,
        );
        return { phase: "written", definition: unquote(answer) } as State;
      })
      .then((next) => !cancelled && setState(next))
      .catch((error) => {
        if (cancelled) return;
        if (!reported.current) {
          reported.current = true;
          session.aiFailed(error);
        }
        setState({ phase: "failed" });
      });
    return () => {
      cancelled = true;
    };
    // Starts once, when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const insertAside = (definition: string) => {
    const { editor, renderer } = session;
    if (!editor) return;
    const markdown = `:::aside\n**${term}.** ${definition}\n:::`;
    editor.chain().focus().insertContentAt(Math.min(after, editor.state.doc.content.size), renderer.parse(markdown).content ?? []).run();
    onClose();
  };
  const addToGlossary = (definition: string) => {
    setState({ phase: "looking" });
    adminAddTerm(term, definition).then(
      () => {
        session.reloadGlossary();
        setState({ phase: "added" });
      },
      (error) => {
        session.aiFailed(error);
        setState({ phase: "written", definition });
      },
    );
  };
  const tone = (state.phase === "existing" || state.phase === "added" ? "var(--grn)" : "var(--vio)") as string;

  return (
    <div className="ag-cardx" role="group" aria-label={`Define ${term}`}>
      <div className="ph">
        <span>✦ Define “{term}”</span>
        <span className="sp" />
        {state.phase === "existing" && (
          <span className="tp" style={{ "--c": tone } as CSSProperties}>
            your glossary
          </span>
        )}
        {state.phase === "written" && (
          <span className="tp" style={{ "--c": "var(--warn)" } as CSSProperties}>
            not in your glossary
          </span>
        )}
      </div>
      {state.phase === "looking" && (
        <>
          <p className="sub" role="status">
            Looking in your glossary first
          </p>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
        </>
      )}
      {state.phase === "existing" && (
        <>
          <div className="pv">{state.entry.definition}</div>
          <p className="sub">The glossary already has this entry; nothing was written.</p>
          <div className="k-ai-acts">
            <Link className="k-btn go" href="/admin/glossary" target="_blank">
              Open the entry
            </Link>
            <button type="button" onClick={() => insertAside(state.entry.definition)}>
              Insert it as an aside
            </button>
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      )}
      {state.phase === "written" && (
        <>
          <div className="pv">{state.definition}</div>
            <p className="sub">
              {fromDraft ? "Your sentence from the draft" : session.aiSelectionOnly ? "Written without reading the draft" : "Written from the draft and the site"}; read it before you keep it.
            </p>
          <div className="k-ai-acts">
            <button className="go" type="button" onClick={() => addToGlossary(state.definition)}>
              Add to the glossary
            </button>
            <button type="button" onClick={() => insertAside(state.definition)}>
              Insert as an aside
            </button>
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      )}
      {state.phase === "added" && (
        <>
          <p className="sub">Added “{term}” to the glossary.</p>
          <div className="k-ai-acts">
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      )}
      {state.phase === "failed" && (
        <div className="k-ai-acts">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
