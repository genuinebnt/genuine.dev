"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useMemo, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { findMatches, groupBySection, replaceMatches, replacementFor, type FindOptions } from "../../lib/editor/find";
import { jumpTo } from "./panelTree";
import type { EditorSession } from "./useEditorSession";

/** The most results listed; the count above them still says how many there are. */
const LISTED = 200;

/** The search box, so ⌘F can take the focus back to it while the panel is already open. */
export const FIND_FIELD = "ed-find-field";
/** A longer selection was made to be edited, not searched for. */
const MAX_SEED = 80;

/** What the author has selected, when it is short enough to be what they mean to look for. */
function seedFrom({ editor }: EditorSession): string {
  if (!editor) return "";
  const { from, to, $from, $to } = editor.state.selection;
  return $from.sameParent($to) && to - from <= MAX_SEED ? editor.state.doc.textBetween(from, to) : "";
}

/**
 * Find and replace, over prose and over directive sources (Refresh30, M309). Results are grouped by the section they
 * sit in, with their context, and marked in the text; once a replacement is typed each shows the old words struck through and the new ones
 * beside them, so "Replace all" is no surprise.
 */
export function Find({ session }: { session: EditorSession }) {
  const { editor } = session;
  const [options, setOptions] = useState<FindOptions>(() => ({ query: seedFrom(session), caseSensitive: false, wholeWord: false, regex: false }));
  const [replacement, setReplacement] = useState("");
  const [current, setCurrent] = useState(0);
  const version = useEditorState({ editor, selector: ({ editor: e }) => e?.state.doc ?? null });
  const result = useMemo(() => (version ? findMatches(version, options) : { matches: [], blocks: 0, error: null }), [version, options]);
  const groups = useMemo(() => groupBySection(result.matches.slice(0, LISTED)), [result.matches]);
  const toggle = (key: "caseSensitive" | "wholeWord" | "regex") => setOptions((o) => ({ ...o, [key]: !o[key] }));

  useEffect(() => {
    if (!editor) return;
    const marked = result.matches.map((match, index) => ({ match, index })).filter(({ match }) => !match.source);
    editor.commands.showFound(marked.map(({ match }) => match), marked.findIndex(({ index }) => index === current));
  }, [editor, result.matches, current]);
  useEffect(() => () => void (editor && !editor.isDestroyed && editor.commands.showFound([], 0)), [editor]);

  const select = (index: number) => {
    const match = result.matches[index];
    if (!match || !editor) return;
    setCurrent(index);
    if (match.source) jumpTo(session, match.from);
    else editor.chain().focus().setTextSelection({ from: match.from, to: match.to }).scrollIntoView().run();
  };
  const replace = (all: boolean) => {
    if (!editor) return;
    const targets = all ? result.matches : result.matches.slice(current, current + 1);
    if (targets.length === 0) return;
    editor.view.dispatch(replaceMatches(editor.state.tr, targets, options, replacement));
  };

  const total = result.matches.length;
  /** The next match (or the one before), round the ends. The focus stays in the box, so Enter can go on. */
  const step = (by: number) => {
    if (total === 0) return;
    const next = (current + by + total) % total;
    const match = result.matches[next];
    setCurrent(next);
    if (match.source) jumpTo(session, match.from);
    else editor?.chain().setTextSelection({ from: match.from, to: match.to }).scrollIntoView().run();
  };
  const sections = new Set(result.matches.map((match) => match.section)).size;
  return (
    <div className="ed-find">
      <div className="ed-ff" data-tile="editor-find-field">
        <input {...fieldProps("search")} id={FIND_FIELD} className="k-inp" value={options.query} placeholder="Find" aria-label="Find" autoFocus onFocus={(event) => event.target.select()} onChange={(event) => setOptions({ ...options, query: event.target.value })} onKeyDown={(event) => event.key === "Enter" && step(event.shiftKey ? -1 : 1)} />
        {options.query && !result.error && (
          <span className="meta">
            {total} in {sections} section{sections === 1 ? "" : "s"}
          </span>
        )}
      </div>
      <input {...fieldProps("code")} className="k-inp" value={replacement} placeholder="Replace" aria-label="Replace" onChange={(event) => setReplacement(event.target.value)} />
      <div className="chips">
        <button className={`k-chip sm${options.caseSensitive ? " on" : ""}`} type="button" aria-pressed={options.caseSensitive} onClick={() => toggle("caseSensitive")}>
          Aa
        </button>
        <button className={`k-chip sm${options.wholeWord ? " on" : ""}`} type="button" aria-pressed={options.wholeWord} onClick={() => toggle("wholeWord")}>
          Whole word
        </button>
        <button className={`k-chip sm${options.regex ? " on" : ""}`} type="button" aria-pressed={options.regex} onClick={() => toggle("regex")}>
          .*
        </button>
      </div>
      {(result.error || !options.query || total === 0) && (
        <span className="cap" style={result.error ? { color: "var(--bad)" } : undefined}>
          {result.error ?? (options.query ? "No matches in this document" : "Type to search this document")}
        </span>
      )}
      {groups.map((group) => (
        <div key={`${group.section}-${group.items[0].index}`} className="ed-fg tree">
          <span className="ed-fk">
            {group.section || "Before the first heading"} · {group.items.length}
          </span>
          {group.items.map(({ match, index }) => (
            <button key={`${match.from}-${match.source?.start ?? 0}`} type="button" className={`it${index === current ? " on" : ""}`} onClick={() => select(index)}>
              <span className="k">{match.code}</span>
              <span className="t">
                {match.before}
                {replacement ? (
                  <>
                    <span className="old">{match.match}</span> <span className="new">{replacementFor(match, options, replacement)}</span>
                  </>
                ) : (
                  <b style={{ color: "var(--acc)" }}>{match.match}</b>
                )}
                {match.after}
              </span>
            </button>
          ))}
        </div>
      ))}
      {total > 0 && (
        <div className="acts">
          <button className="all" type="button" data-tile="editor-replace-all" onClick={() => replace(true)}>
            Replace all {total}
          </button>
          <button className="k-btn xs" type="button" onClick={() => replace(false)}>
            Replace this one
          </button>
        </div>
      )}
    </div>
  );
}
