"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { caretKind } from "../../lib/editor/composeTargets";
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

/**
 * The Tools tab (board "Editor assistant tools", "one list of tools"): every built-in tool, those that
 * apply to what the caret or selection is in first, the rest greyed with what they need. It reads the
 * same registry as `/ai` and the selection tooltip, so it never lists something the other two do not.
 */
export function ToolsTab({ session }: { session: EditorSession }) {
  const { editor, aiModel } = session;
  const [query, setQuery] = useState("");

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

  const here = states.filter((state) => state.enabled && state.tool.places !== "document");
  const wholePost = states.filter((state) => state.enabled && state.tool.places === "document");
  const elsewhere = states.filter((state) => !state.enabled);
  const heading = place ? `${place.selected ? "Selection" : "At the caret"} · ${PLACE_LABEL[place.kind]}${place.selected ? `, ${place.words} words` : ""}` : "At the caret";

  const row = ({ tool, enabled, why }: (typeof states)[number]) => {
    const look = GROUP_LOOK[tool.group];
    return (
      <button key={tool.id} type="button" className={`ed-tool${enabled ? "" : " off"}`} disabled={!enabled || (!aiModel && !tool.modelFree)} onClick={() => runTool(session, tool)}>
        <i style={{ "--c": look.tone } as CSSProperties}>{look.icon}</i>
        <span>
          <b>{tool.label}</b>
          <small>{enabled ? tool.hint || tool.group : why}</small>
        </span>
        <em>{enabled ? tool.cost : "off"}</em>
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
        <Typeahead value={query} onChange={setQuery} items={TOOL_SUGGESTIONS} placeholder="Find a tool…" aria-label="Find a tool" />
      </label>
      {!aiModel && session.aiReason && <p className="cap">{session.aiReason}</p>}
      {here.length > 0 && <div className="ed-tools-group">{heading}</div>}
      {here.map(row)}
      {wholePost.length > 0 && <div className="ed-tools-group">Whole post</div>}
      {wholePost.map(row)}
      {elsewhere.length > 0 && <div className="ed-tools-group">Not here</div>}
      {elsewhere.map(row)}
      {states.length === 0 && <p className="cap">No tool matches “{query.trim()}”.</p>}
    </div>
  );
}
