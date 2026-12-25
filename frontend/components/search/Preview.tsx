"use client";

import type { ReactNode } from "react";
import { plural } from "../../lib/plural";
import type { MatchKind, PaletteItem } from "../../lib/search/palette";
import { parseSnippet } from "../../lib/searchSnippet";
import type { ToolKind } from "../../lib/tools";
import { KeyWords } from "../KeyHint";
import { capitalised, kindLabel, topicOf } from "./PaletteRow";

const TOOL_LABEL: Record<ToolKind, string> = { calc: "Calculator", convert: "Conversion", date: "Date", zone: "Time zone", base: "Number base", colour: "Colour", text: "Text", encode: "Encoding" };
const FOUND_BY: Record<MatchKind, string> = { title: "Title", tag: "Tag", text: "Its text", meaning: "Meaning" };

function Snippet({ text }: { text: string }) {
  return parseSnippet(text).map((segment, i) => (segment.match ? <mark key={i}>{segment.text}</mark> : <span key={i}>{segment.text}</span>));
}

type Shown = { title: string; body?: ReactNode; facts: [label: string, value: string][] };

function shown(item: PaletteItem): Shown {
  switch (item.type) {
    case "doc":
      return {
        title: item.doc.title,
        // A title match is explained by the title; the summary says more than a fragment would.
        body: item.snippet && (item.match !== "title" || !item.doc.summary) ? <Snippet text={item.snippet} /> : item.doc.summary,
        facts: [
          ["Kind", kindLabel(item.doc.kind)],
          ["Read", `${item.doc.reading_min} min`],
          ["Topic", capitalised(topicOf(item.doc)) || "None"],
          ...(item.match ? ([["Found by", FOUND_BY[item.match]]] as [string, string][]) : []),
        ],
      };
    case "code":
      return {
        title: item.hit.filename ?? item.hit.language,
        body: <code className="sp-prev-code">{item.hit.text}</code>,
        facts: [
          ["In", item.hit.title],
          ["Line", String(item.hit.line)],
        ],
      };
    case "tag":
      return { title: `#${item.tag}`, body: `${plural(item.count, "page carries", "pages carry")} this tag.`, facts: [] };
    case "tool":
      return { title: item.tool.title, body: item.tool.sub, facts: [["Kind", TOOL_LABEL[item.tool.kind]], ...(item.tool.facts ?? [])] };
    case "command":
      return { title: item.command.label, body: item.command.sub, facts: item.command.keys ? [["Keys", item.command.keys]] : [] };
    case "card":
      return { title: item.card.title, body: item.card.sub, facts: [] };
    case "kept":
      return { title: item.title, body: item.sub, facts: [] };
    case "chat":
      return { title: item.chat.title, body: item.chat.preview, facts: [] };
  }
}

/** The pane beside the results: what the selected one is about, in more words than its row has room for. */
export function Preview({ item }: { item: PaletteItem }) {
  const { title, body, facts } = shown(item);
  return (
    <div className="sp-prev">
      <div className="sp-prev-t">{title}</div>
      {body && <div className="sp-prev-snip">{body}</div>}
      {facts.length > 0 && (
        <div className="ly-kv">
          {facts.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>
                <KeyWords>{value}</KeyWords>
              </b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
