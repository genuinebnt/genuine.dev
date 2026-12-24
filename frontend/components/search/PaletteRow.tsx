"use client";

import type { CSSProperties } from "react";
import { useLongPress } from "../../hooks/useLongPress";
import { highlightRuns } from "../../lib/search/fuzzy";
import { scopeOfGroup, type PaletteGroup, type PaletteItem, type ResultScope } from "../../lib/search/palette";
import { timeAgo } from "../../lib/admin/notifications";
import { plural } from "../../lib/plural";
import { deriveTopic, topicColor } from "../../lib/topic";
import { KeyHint } from "../KeyHint";
import { Icon, iconOf } from "./icons";

const KIND_LABEL: Record<string, string> = { post: "Post", wiki: "Wiki", page: "Page" };

export function topicOf(doc: { topic: string | null; tags: string[] }): string {
  return deriveTopic({ topic: doc.topic ?? undefined, tags: doc.tags });
}

export const capitalised = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

export const kindLabel = (kind: string): string => KIND_LABEL[kind] ?? "Page";

/** What a row says: its title, a few words after it, and what it is at the end. `keys` stands there instead for a command that has a key. */
type RowText = { color: string; title: string; sub: string; end: string; keys?: string };

export function rowText(item: PaletteItem): RowText {
  switch (item.type) {
    case "doc":
      return { color: topicColor(topicOf(item.doc)), title: item.doc.title, sub: item.doc.summary ?? "", end: `${kindLabel(item.doc.kind)} · ${item.doc.reading_min} min` };
    case "code":
      return { color: item.doc ? topicColor(topicOf(item.doc)) : "var(--mut)", title: item.hit.text, sub: `${item.hit.filename ?? item.hit.language} · ${item.hit.title}`, end: `line ${item.hit.line}` };
    case "tag":
      return { color: topicColor(item.tag), title: `#${item.tag}`, sub: "", end: plural(item.count, "page") };
    case "command":
      return { color: item.command.section === "agent" || item.command.section === "next" ? "var(--vio)" : "var(--mut)", title: item.command.label, sub: item.command.sub ?? "", end: "", keys: item.command.keys };
    case "tool":
      return { color: "var(--acc)", title: item.tool.title, sub: item.tool.sub, end: "Copy" };
    case "card":
      return { color: "var(--mut)", title: item.card.title, sub: item.card.sub, end: "" };
    case "kept":
      return { color: "var(--vio)", title: item.title, sub: item.sub, end: "" };
    case "chat":
      return { color: "var(--mut)", title: item.chat.title, sub: "", end: timeAgo(item.chat.updated_at, new Date()) };
  }
}

/** The title with what the query matched marked: the letters a command was found by (`at`), else the first place the words appear. */
function Title({ text, query, at }: { text: string; query: string; at?: number[] }) {
  if (at) return highlightRuns(text, at).map((run, i) => (run.hit ? <mark key={i}>{run.text}</mark> : run.text));
  const words = query.trim().toLowerCase();
  const from = words ? text.toLowerCase().indexOf(words) : -1;
  if (from < 0) return text;
  return (
    <>
      {text.slice(0, from)}
      <mark>{text.slice(from, from + words.length)}</mark>
      {text.slice(from + words.length)}
    </>
  );
}

/**
 * One result. On a wide screen it is one line, because the pane beside it says the rest; a phone has no pane, so the row's facts go
 * under the title, and ⋯ or a press held on it opens what ⌘K opens.
 */
export function PaletteRow({
  item,
  index,
  selected,
  query,
  marks,
  phone,
  beside,
  digit,
  onSelect,
  onOpen,
  onActions,
}: {
  item: PaletteItem;
  index: number;
  selected: boolean;
  query: string;
  marks?: number[];
  phone: boolean;
  /** The preview pane is open, so what it says is left out here. */
  beside: boolean;
  /** The number that opens it with ⌥. */
  digit?: number;
  onSelect: (index: number) => void;
  onOpen: (item: PaletteItem, newTab: boolean) => void;
  onActions: (index: number) => void;
}) {
  const { color, title, sub, end, keys } = rowText(item);
  const hold = useLongPress(() => onActions(index));
  const below = [end, sub].filter(Boolean).join(" · ");
  const swatch = item.type === "tool" ? item.tool.swatch : undefined;
  return (
    <li id={`sp-opt-${index}`} role="option" aria-selected={selected} className={phone ? "sp-line" : undefined}>
      <button
        type="button"
        tabIndex={-1}
        className={`sp-opt${selected ? " sp-sel" : ""}`}
        style={{ "--c": color } as CSSProperties}
        onMouseMove={() => !selected && onSelect(index)}
        {...(phone ? hold : {})}
        onClick={(event) => onOpen(item, event.metaKey || event.ctrlKey)}
      >
        {swatch ? <span className="ic tl-swatch" style={{ "--sw": swatch } as CSSProperties} /> : <span className="ic">{<Icon name={iconOf(item)} />}</span>}
        <span className="tx">
          <span className={item.type === "code" ? "sp-code" : undefined}>
            <Title text={title} query={query} at={marks} />
          </span>
          {phone ? below && <small>{below}</small> : sub && !(beside && item.type === "doc") && <small>{sub}</small>}
        </span>
        {!phone &&
          (digit ? (
            <span className="sp-keys">
              <KeyHint>⌥</KeyHint>
              <KeyHint>{digit}</KeyHint>
            </span>
          ) : keys ? (
            <KeyHint>{keys}</KeyHint>
          ) : (
            end && <small>{beside && item.type === "doc" ? `${item.doc.reading_min} min` : end}</small>
          ))}
      </button>
      {phone && (
        <button type="button" className="sp-more" aria-label={`Actions for ${title}`} onClick={() => onActions(index)}>
          <Icon name="more" />
        </button>
      )}
    </li>
  );
}

/** What a group is; "Posts · 5 of 11" opens the tab that lists the rest. */
export function GroupHead({ group, onOpen }: { group: PaletteGroup; onOpen: (tab: ResultScope) => void }) {
  const tab = scopeOfGroup(group.key);
  if (group.found === undefined || tab === null) return <span className="sp-grp">{group.label}</span>;
  return (
    <button type="button" className="sp-grp" tabIndex={-1} onClick={() => onOpen(tab)}>
      {group.label} · {group.items.length} of {group.found}
    </button>
  );
}
