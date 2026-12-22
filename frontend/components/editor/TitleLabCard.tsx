"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { slugMayChange } from "../../lib/editor/metadata";
import { toList } from "../../lib/editor/formState";
import { LAB_INSTRUCTION, labHasMaterial, labMaterial, measureOpening, measureTitle, parseLab, rankTitles, slugFollowing, type LabIdeas, type Measured } from "../../lib/editor/titleLab";
import { CARD_TITLE_MAX } from "../../lib/socialCard";
import { SITE_URL } from "../../lib/site";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

type Phase = { name: "short" } | { name: "loading" } | { name: "ready"; ideas: LabIdeas } | { name: "failed" };

/** "34 characters · fits a result", or what a result would cut. */
function lengthNote(idea: Measured, limit: number): { label: string; warn: boolean } {
  if (!idea.over) return { label: `${idea.length} characters${limit === 60 ? " · fits a result" : ""}`, warn: false };
  const tail = idea.shown.split(" ").slice(-2).join(" ").replace(/…$/, "");
  return { label: `${idea.length} characters · a result cuts it at “${tail}…”`, warn: true };
}

/**
 * Title and hook lab (board "Editor · title and hook lab"): five titles and five openings from the draft, each with its
 * length measured here, not trusted to the model, and the search result the picked title would make. A pick fills the
 * Title (and the Share title when ticked) and lets the address follow while it is still the one the old title made.
 */
export function TitleLabCard({ session }: { session: EditorSession }) {
  const { editor, fields, docs } = session;
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [picked, setPicked] = useState(0);
  const [alsoShare, setAlsoShare] = useState(false);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const offered = useRef<string[]>([]);
  const reported = useRef(false);
  const latest = useRef(0);
  // "Ask for five more" reads the draft as it is by then, not as it was when the card opened.
  const current = useRef(session);
  useEffect(() => {
    current.current = session;
  });

  const ask = useCallback(async () => {
    const { fields, docs, ...session } = current.current;
    const round = (latest.current += 1);
    if (!labHasMaterial({ title: fields.title, summary: fields.summary, words: session.stats.words })) {
      setPhase({ name: "short" });
      return;
    }
    setPhase({ name: "loading" });
    try {
      const otherTitles = docs.filter((doc) => doc.status === "published" && doc.slug !== session.initial.slug).map((doc) => doc.title);
      const answer = await session.ask(
        LAB_INSTRUCTION,
        labMaterial({ title: fields.title, summary: fields.summary, markdown: session.markdown(), tags: toList(fields.tags), otherTitles, alreadyOffered: offered.current }),
      );
      if (round !== latest.current) return;
      const parsed = parseLab(answer);
      const ideas = { ...parsed, titles: rankTitles(parsed.titles, { current: fields.title, offered: offered.current }) };
      if (ideas.titles.length === 0 && ideas.openings.length === 0) throw new Error("The AI did not return titles or openings");
      offered.current = [...offered.current, ...ideas.titles].slice(-15);
      setPicked(0);
      setDismissed(new Set());
      setPhase({ name: "ready", ideas });
    } catch (error) {
      if (round !== latest.current) return;
      if (!reported.current) {
        reported.current = true;
        session.aiFailed(error);
      }
      setPhase({ name: "failed" });
    }
  }, []);

  useEffect(() => {
    void ask();
    return () => {
      latest.current += 1;
    };
  }, [ask]);

  const applyTitle = (title: string) => {
    const taken = new Set(docs.filter((doc) => doc.slug !== session.initial.slug).map((doc) => doc.slug));
    const slug = slugFollowing({ previousTitle: fields.title, newTitle: title, slug: fields.slug, mayChange: slugMayChange(session.initial.status, fields.status), taken });
    session.takeFields(
      { title, ...(alsoShare && { ogTitle: title.slice(0, CARD_TITLE_MAX) }), ...(slug && { slug }) },
      { text: "Title set", detail: slug ? `the address now reads ${slug}` : alsoShare ? "and the share title" : undefined },
    );
  };

  const addOpening = (text: string) => {
    if (!editor) return;
    editor.chain().focus().insertContentAt(0, { type: "paragraph", content: [{ type: "text", text }] }).run();
    setDismissed((all) => new Set(all).add(text));
  };

  const ideas = phase.name === "ready" ? phase.ideas : null;
  const titles = ideas?.titles.map(measureTitle) ?? [];
  const openings = ideas?.openings.filter((text) => !dismissed.has(text)).map(measureOpening) ?? [];
  const chosen = titles[picked];
  const host = new URL(SITE_URL).host;

  return (
    <div className="ag-cardx" role="group" aria-label="Title and hook lab">
      <ResultHead title={`✦ Title and hook lab${ideas ? ` · ${titles.length + openings.length} ideas` : ""}`} line={phase.name === "loading" ? "writing" : phase.name === "ready" ? `${titles.length + openings.length} ideas` : phase.name === "short" ? "the draft is too short" : "no answer"} finished={phase.name === "short" || phase.name === "failed"}>
        {ideas && (
          <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>
            lengths measured
          </span>
        )}
      </ResultHead>

      {phase.name === "loading" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <p className="sub" role="status">
            Reading the draft and the post’s title… titles and openings appear as they arrive.
          </p>
        </>
      )}
      {phase.name === "short" && <p className="sub">The draft is too short to suggest from: write the first section, or give a title and a summary.</p>}
      {phase.name === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}

      {ideas && (
        <>
          {titles.map((title, index) => {
            const note = lengthNote(title, 60);
            return (
              <div key={title.text} className={`ea-v${picked === index ? " on" : ""}`}>
                <span className="n">{index + 1}</span>
                <button type="button" className="ea-pick" aria-pressed={picked === index} onClick={() => setPicked(index)}>
                  <b>{title.text}</b>
                  <span className="m" style={note.warn ? ({ color: "var(--warn)" } as CSSProperties) : undefined}>
                    {note.label}
                  </span>
                </button>
                <button className="k-chip sm" type="button" style={picked === index ? ({ "--c": "var(--vio)" } as CSSProperties) : undefined} onClick={() => applyTitle(title.text)}>
                  Use
                </button>
              </div>
            );
          })}
          {chosen && (
            <div className="ag-serp" aria-label="Search preview for the picked title">
              <span className="u">
                {host} › {fields.slug || "…"}
              </span>
              <span className="t">{chosen.shown}</span>
              <span className="d">{fields.metaDescription || fields.summary || "No description yet: search engines will pick a sentence from the page."}</span>
            </div>
          )}
          {titles.length > 0 && (
            <div className="ag-tw">
              <button className="k-chip sm" type="button" aria-pressed={alsoShare} onClick={() => setAlsoShare((on) => !on)}>
                {alsoShare ? "✓ " : ""}Also the share title
              </button>
            </div>
          )}
          {openings.length > 0 && <div className="cap">Openings</div>}
          {openings.map((opening) => {
            const note = lengthNote(opening, 155);
            return (
              <div key={opening.text} className="ea-q">
                {opening.text}{" "}
                <span className="m" style={note.warn ? ({ color: "var(--warn)" } as CSSProperties) : undefined}>
                  {note.label}
                </span>
                <div className="k-ai-acts">
                  <button className="go" type="button" onClick={() => addOpening(opening.text)}>
                    Add as the first paragraph
                  </button>
                  <button type="button" onClick={() => setDismissed((all) => new Set(all).add(opening.text))}>
                    Not this one
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      <div className="k-ai-acts">
        {(phase.name === "ready" || phase.name === "failed") && (
          <button className="go" type="button" onClick={() => void ask()}>
            {phase.name === "failed" ? "Try again" : "Ask for five more"}
          </button>
        )}
      </div>
    </div>
  );
}
