"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useEditorState } from "@tiptap/react";
import { runAction } from "../../lib/actions/registry";
import { currentAfterReplace, findMatches, groupBySection, patternProblem, replacementFor, type FindOptions } from "../../lib/editor/find";
import { plural } from "../../lib/plural";
import { KeyHint } from "../KeyHint";
import { walkTree } from "./panelTree";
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
export function Find({ session, seed, onSeeded }: { session: EditorSession; /** Words another action asked to look for; taken once. */ seed: string | null; onSeeded: () => void }) {
  const { editor } = session;
  const [options, setOptions] = useState<FindOptions>(() => ({ query: seedFrom(session), caseSensitive: false, wholeWord: false, regex: false }));
  const [replacement, setReplacement] = useState("");
  const [at, setCurrent] = useState(0);
  /** How many "Replace all" just changed, said until the next search. */
  const [replaced, setReplaced] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seed === null) return;
    setOptions((current) => ({ ...current, query: seed }));
    setReplaced(0);
    setCurrent(0);
    onSeeded();
  }, [seed, onSeeded]);
  const version = useEditorState({ editor, selector: ({ editor: e }) => e?.state.doc ?? null });
  const result = useMemo(() => (version ? findMatches(version, options) : { matches: [], blocks: 0, error: null }), [version, options]);
  const groups = useMemo(() => groupBySection(result.matches.slice(0, LISTED)), [result.matches]);
  const total = result.matches.length;
  // Editing the text can take matches away; the current one stays on the list.
  const current = total ? Math.min(at, total - 1) : 0;
  const search = (next: Partial<FindOptions>) => {
    setReplaced(0);
    setOptions((o) => ({ ...o, ...next }));
  };
  const toggle = (key: "caseSensitive" | "wholeWord" | "regex") => search({ [key]: !options[key] });

  useEffect(() => {
    if (!editor) return;
    const marked = result.matches.map((match, index) => ({ match, index })).filter(({ match }) => !match.source);
    editor.commands.showFound(marked.map(({ match }) => match), marked.findIndex(({ index }) => index === current));
  }, [editor, result.matches, current]);
  useEffect(() => () => void (editor && !editor.isDestroyed && editor.commands.showFound([], 0)), [editor]);
  // Stepping with Enter can leave the current row out of sight in a long list.
  useEffect(() => {
    list.current?.querySelector(".it.on")?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const select = (index: number, keepFocus = false) => {
    const match = result.matches[index];
    if (!match) return;
    setCurrent(index);
    runAction("editor.goTo", match.source ? { pos: match.from, keepFocus } : { pos: match.from, to: match.to, keepFocus });
  };
  const replace = (all: boolean) => {
    const replaced = runAction("editor.replace", { ...options, replacement, all, index: current });
    if (!replaced.ok || !editor) return;
    if (all) setReplaced((replaced.content as { replaced: number }).replaced);
    else setCurrent(currentAfterReplace(current, total, findMatches(editor.state.doc, options).matches.length));
  };

  /** The next match (or the one before), round the ends. The focus stays in the box, so Enter can go on. */
  const step = (by: number) => {
    if (total > 0) select((current + by + total) % total, true);
  };
  const onQueryKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") step(event.shiftKey ? -1 : 1);
    if (event.key === "ArrowDown" && total > 0) {
      event.preventDefault();
      list.current?.querySelector<HTMLElement>(".it")?.focus();
    }
  };
  const sections = new Set(result.matches.map((match) => match.section)).size;
  const note = result.error ? patternProblem(result.error) : !options.query ? "Type to search this document" : total > 0 ? "" : replaced ? `Replaced ${replaced}.` : "No matches in this document";
  return (
    // Escape hands the keys back to the text, on the match last looked at; the panel stays open.
    <div className="ed-find" onKeyDown={(event) => event.key === "Escape" && editor?.commands.focus()}>
      <div className="ed-ff" data-tile="editor-find-field">
        <input {...fieldProps("search")} id={FIND_FIELD} className="k-inp" value={options.query} placeholder="Find" aria-label="Find" autoFocus onFocus={(event) => event.target.select()} onChange={(event) => search({ query: event.target.value })} onKeyDown={onQueryKey} />
        <span className="meta" role="status">
          {total > 0 && `${total} in ${plural(sections, "section")}`}
        </span>
      </div>
      <input {...fieldProps("code")} className="k-inp" value={replacement} placeholder="Replace" aria-label="Replace" onChange={(event) => setReplacement(event.target.value)} onKeyDown={(event) => event.key === "Enter" && replace(false)} />
      <div className="chips">
        <button className={`k-chip sm${options.caseSensitive ? " on" : ""}`} type="button" aria-pressed={options.caseSensitive} aria-label="Match case" data-tip="Match case" onClick={() => toggle("caseSensitive")}>
          Aa
        </button>
        <button className={`k-chip sm${options.wholeWord ? " on" : ""}`} type="button" aria-pressed={options.wholeWord} onClick={() => toggle("wholeWord")}>
          Whole word
        </button>
        <button className={`k-chip sm${options.regex ? " on" : ""}`} type="button" aria-pressed={options.regex} aria-label="Regular expression" data-tip="Regular expression" onClick={() => toggle("regex")}>
          .*
        </button>
      </div>
      {note && (
        <span className={`cap${result.error ? " bad" : ""}`} role="status">
          {note}
          {replaced > 0 && total === 0 && <KeyHint as="span"> ⌘Z puts them back.</KeyHint>}
        </span>
      )}
      <div ref={list} className="ed-fres" onKeyDown={walkTree}>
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
      </div>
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
