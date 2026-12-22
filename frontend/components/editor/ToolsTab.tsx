"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { caretKind } from "../../lib/editor/composeTargets";
import { COST_WORD, stageOf } from "../../lib/editor/stages";
import { TOOLS, toolStates, type CaretKind, type ToolGroup } from "../../lib/editor/tools";
import type { Suggestion } from "../../lib/search/suggest";
import { Typeahead } from "../ui/Typeahead";
import { runTool } from "./runTool";
import type { EditorSession } from "./useEditorSession";

const GROUP_LOOK: Record<ToolGroup, { icon: string; tone: string }> = {
  Write: { icon: "✎", tone: "var(--vio)" },
  Clarity: { icon: "≈", tone: "var(--vio)" },
  Structure: { icon: "▦", tone: "var(--acc)" },
  Code: { icon: "</>", tone: "var(--grn)" },
  Evidence: { icon: "“", tone: "var(--fnc)" },
  Visual: { icon: "▣", tone: "var(--vio)" },
};

/** The tools whose own sign says more than their group's. */
const TOOL_ICON: Record<string, string> = { "run-block": ">_", "explain-code": "≡", "add-test": "✓", "types-diagram": "⟨⟩" };

const PLACE_LABEL: Record<CaretKind, string> = {
  empty: "an empty line",
  paragraph: "a paragraph",
  heading: "a heading",
  code: "a code block",
  list: "a list",
  table: "a table",
  directive: "a block",
  other: "a block",
};

const TOOL_SUGGESTIONS: Suggestion[] = TOOLS.map((tool) => ({ value: tool.label, detail: tool.group, keywords: [tool.hint] }));

/** How many of the tools that fit the caret show before the author asks for the rest. */
const FIRST_SHOWN = 4;

/**
 * The Tools tab (EditorRoom.dc.html section 2): the tools that fit what the caret or selection is in, then, on request, those
 * that need something else and what they need. It reads the same registry as `/ai` and the selection tooltip, so it never lists
 * something the other two do not.
 */
export function ToolsTab({ session }: { session: EditorSession }) {
  const { editor, aiModel } = session;
  const [query, setQuery] = useState("");
  const [more, setMore] = useState({ here: false, elsewhere: false });

  const place = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const { from, to, empty } = e.state.selection;
      return { kind: caretKind(e.state.doc, from), selected: !empty, words: empty ? 0 : e.state.doc.textBetween(from, to, " ").split(/\s+/).filter(Boolean).length };
    },
  });

  const states = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return toolStates(place?.kind ?? "other", place?.selected ?? false).filter(({ tool }) => !needle || `${tool.label} ${tool.hint} ${tool.group}`.toLowerCase().includes(needle));
  }, [place, query]);

  // What works on the whole post is in the AI tab; asked for by name here, it says where.
  const staged = query.trim() ? states.filter((state) => state.tool.places === "document") : [];
  const atCaret = states.filter((state) => state.tool.places !== "document");
  const here = atCaret.filter((state) => state.enabled);
  const elsewhere = atCaret.filter((state) => !state.enabled);
  const shownHere = query.trim() || more.here ? here : here.slice(0, FIRST_SHOWN);
  const shownElsewhere = query.trim() || more.elsewhere ? elsewhere : [];
  const heading = place ? `${place.selected ? "Selection" : "At the caret"} · ${PLACE_LABEL[place.kind]}${place.selected ? `, ${place.words} words` : ""}` : "At the caret";

  const row = ({ tool, enabled, why }: (typeof states)[number]) => {
    const look = GROUP_LOOK[tool.group];
    return (
      <button key={tool.id} type="button" className={`ed-tool${enabled ? "" : " off"}`} disabled={!enabled || (!aiModel && !tool.modelFree)} onClick={() => runTool(session, tool)}>
        <i style={{ "--c": look.tone } as CSSProperties}>{TOOL_ICON[tool.id] ?? look.icon}</i>
        <span>
          <b>{tool.label}</b>
          {(tool.hint || !enabled) && <small>{enabled ? tool.hint : why}</small>}
        </span>
        <em>{enabled ? COST_WORD[tool.cost] : "off"}</em>
      </button>
    );
  };

  return (
    <div className="ed-tools">
      <label className="ed-tools-find">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <Typeahead listsMatches value={query} onChange={setQuery} items={TOOL_SUGGESTIONS} placeholder="Find a tool…" aria-label="Find a tool" />
      </label>
      {!aiModel && session.aiReason && <p className="cap">{session.aiReason}</p>}
      {here.length > 0 && <div className="ed-tools-group">{heading}</div>}
      {shownHere.map(row)}
      {shownHere.length < here.length && (
        <button type="button" className="ed-more" onClick={() => setMore((now) => ({ ...now, here: true }))}>
          {here.length - shownHere.length} more for {place ? PLACE_LABEL[place.kind] : "this place"}
        </button>
      )}
      {shownElsewhere.map(row)}
      {shownElsewhere.length < elsewhere.length && (
        <button type="button" className="ed-more" onClick={() => setMore((now) => ({ ...now, elsewhere: true }))}>
          {elsewhere.length} that need something else
        </button>
      )}
      {staged.map(({ tool }) => (
        <p key={tool.id} className="cap">
          {tool.label} is in ✦ AI, under {stageOf(tool.id)?.label}.
        </p>
      ))}
      {!query.trim() && <p className="cap">Tools for the whole post are in ✦ AI, by stage.</p>}
      {states.length === 0 && <p className="cap">No tool matches “{query.trim()}”.</p>}
    </div>
  );
}
