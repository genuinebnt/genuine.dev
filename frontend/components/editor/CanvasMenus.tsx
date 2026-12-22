"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { Range } from "@tiptap/core";
import type { AdminItem } from "../../lib/admin/types";
import { matchSlash, SLASH_ITEMS, type InsertItem, type SlashMatch } from "../../lib/editor/blocks";
import { composeActionsFor, type ComposeAction } from "../../lib/editor/compose";
import { blockTargetAt, caretKind, insertTargetAt } from "../../lib/editor/composeTargets";
import type { TriggerStorage } from "./extensions/suggestions";
import { Popover } from "./Popover";
import { kindColour } from "./WorkspaceChrome";
import type { EditorSession } from "./useEditorSession";

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** The label with the matched span marked, as the board's `<mark>` does. */
function Marked({ text, mark }: { text: string; mark: [number, number] | null }) {
  if (!mark) return <>{text}</>;
  return (
    <>
      {text.slice(0, mark[0])}
      <mark>{text.slice(mark[0], mark[1])}</mark>
      {text.slice(mark[1])}
    </>
  );
}

/** Arrow keys, Enter and Tab for a menu that lives over the editor; the editor keeps focus. */
function useMenuKeys(
  keys: TriggerStorage | undefined,
  count: number,
  choose: (index: number) => void,
  extra?: (event: KeyboardEvent) => boolean,
) {
  const [picked, setActive] = useState(0);
  // The list can shrink under the highlight as the query narrows; both the keys and the row shown use the clamped index.
  const active = Math.min(picked, Math.max(0, count - 1));
  useEffect(() => {
    if (!keys) return;
    keys.onKeyDown = (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive(count ? (active + step + count) % count : 0);
        return true;
      }
      if (event.key === "Enter") {
        if (!count) return false;
        choose(active);
        return true;
      }
      return extra?.(event) ?? false;
    };
    return () => {
      keys.onKeyDown = () => false;
    };
  }, [keys, count, choose, active, extra]);
  return [active, setActive] as const;
}

/** The block a trigger was typed in, when the trigger is all it holds: replaced whole. */
function triggerRange(session: EditorSession, range: Range): Range {
  const { editor } = session;
  if (!editor) return range;
  const $from = editor.state.doc.resolve(range.from);
  const parent = $from.parent;
  const typed = editor.state.doc.textBetween(range.from, range.to);
  return $from.depth === 1 && parent.type.name === "paragraph" && parent.textContent === typed ? { from: $from.before(), to: $from.after() } : range;
}

/** The on-screen box of the top-level block holding the caret, so a menu can open past it. */
function activeBlockRect(editor: EditorSession["editor"]): DOMRect | null {
  if (!editor) return null;
  const { $from } = editor.state.selection;
  if ($from.depth < 1) return null;
  const dom = editor.view.nodeDOM($from.before(1));
  return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
}

type SlashOption = { kind: "item"; match: SlashMatch } | { kind: "ai" } | { kind: "action"; action: ComposeAction };

/** `/ai` on its own lists what the assistant can do for the block you are in; text after it is a request. */
const AI_COMMAND = /^ai(?:\s+(.*))?$/i;

/**
 * The `/` menu: the best-matching group in full, other matches below, and "Ask AI to write"
 * the thing typed (Editor board, `.ed-slash`). Tab shows every block.
 */
export function SlashMenu({ session, onImage, onCodebase, onTrace }: { session: EditorSession; onImage: (mode: "upload" | "library") => void; onCodebase: () => void; onTrace: () => void }) {
  const { slash, editor, renderer } = session;
  const [all, setAll] = useState(false);
  const query = slash?.query ?? "";
  useEffect(() => setAll(false), [slash === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const aiCommand = session.aiModel ? AI_COMMAND.exec(query.trim()) : null;
  const aiRequest = aiCommand ? (aiCommand[1] ?? "").trim() : query.trim();
  const result = useMemo(() => matchSlash(all || aiCommand ? "" : query), [all, aiCommand, query]);
  const kind = useMemo(() => {
    if (!editor || !slash) return "other" as const;
    const found = caretKind(editor.state.doc, slash.range.from);
    // The trigger text itself makes the line look non-empty.
    return found === "paragraph" && editor.state.doc.resolve(slash.range.from).parent.textContent.trim() === `/${query}`.trim() ? ("empty" as const) : found;
  }, [editor, slash, query]);
  const actions = useMemo(() => (aiCommand ? composeActionsFor(kind) : []), [aiCommand, kind]);
  const askable = Boolean(session.aiModel) && aiRequest.length > 0;
  const options: SlashOption[] = useMemo(
    () => [
      ...actions.map((action): SlashOption => ({ kind: "action", action })),
      ...(aiCommand ? [] : [...result.best, ...result.also].map((match): SlashOption => ({ kind: "item", match }))),
      ...(askable ? [{ kind: "ai" } as SlashOption] : []),
    ],
    [actions, aiCommand, result, askable],
  );

  /** Clears what was typed and says where an answer should go. */
  const clearTrigger = () => {
    if (!editor || !slash) return null;
    const range = triggerRange(session, slash.range);
    editor.chain().focus().deleteRange(range).run();
    // The paragraph held only the trigger, so it is gone and the answer takes its place.
    return range.from !== slash.range.from ? range.from : null;
  };
  const askAssistant = (instruction: string, onBlock: boolean) => {
    if (!editor || !slash) return;
    const replacedAt = clearTrigger();
    const doc = editor.state.doc;
    const at = replacedAt ?? editor.state.selection.from;
    const target = replacedAt !== null ? ({ mode: "insert", from: at, to: at } as const) : onBlock ? blockTargetAt(doc, at) : insertTargetAt(doc, at);
    void session.composer.run(instruction, target);
  };

  const insert = async (item: InsertItem | null) => {
    if (!editor || !slash) return;
    const range = triggerRange(session, slash.range);
    if (item?.insert.kind === "image") {
      editor.chain().focus().deleteRange(range).run();
      onImage("upload");
      return;
    }
    if (item?.insert.kind === "codebase") {
      editor.chain().focus().deleteRange(range).run();
      onCodebase();
      return;
    }
    if (item?.insert.kind === "trace") {
      editor.chain().focus().deleteRange(range).run();
      onTrace();
      return;
    }
    if (item?.insert.kind === "markdown") {
      editor.chain().focus().insertContentAt(range, renderer.parse(item.insert.source).content ?? []).run();
      return;
    }
    askAssistant(aiRequest, false);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    if (option.kind === "action") askAssistant(option.action.instruction, option.action.onBlock);
    else void insert(option.kind === "item" ? option.match.item : null);
  };
  const [active, setActive] = useMenuKeys(editor?.storage.slashTrigger, options.length, choose, (event) => {
    if (event.key !== "Tab") return false;
    setAll(true);
    return true;
  });

  if (!slash || !slash.rect) return null;
  let index = -1;
  const row = (option: SlashOption, hint: ReactNode, key: string) => {
    index += 1;
    const at = index;
    return (
      <button key={key} type="button" className={`ed-opt${active === at ? " on" : ""}`} onMouseEnter={() => setActive(at)} onClick={() => choose(at)}>
        {hint}
        {active === at && <kbd>↵</kbd>}
      </button>
    );
  };

  return (
    <Popover anchor={slash.rect} keepClear={activeBlockRect(editor)} onClose={() => editor?.commands.focus()} className="ed-slash">
      <div className="q">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        {aiCommand ? "Assistant" : "Insert block"}{query && !all ? <> · <b>{query}</b></> : ""}
        <kbd style={{ marginLeft: "auto" }}>esc</kbd>
      </div>
      {options.length === 0 && <span className="gh">Nothing matches “{query}”</span>}
      {actions.length > 0 && <span className="gh">{kind === "empty" ? "On this line" : "On this block"}</span>}
      {actions.map((action) =>
        row(
          { kind: "action", action },
          <>
            <span className="ic" style={{ "--c": "var(--vio)" } as CSSProperties}>
              ✦
            </span>
            <span>
              <b>{action.label}</b>
              <small>{[action.onBlock ? "changes this block" : "adds a block", action.hint].filter(Boolean).join(" · ")}</small>
            </span>
          </>,
          `action-${action.id}`,
        ),
      )}
      {!aiCommand && result.best.length > 0 && <span className="gh">{all || !query ? "All blocks" : result.group}</span>}
      {!aiCommand && result.best.map((match) =>
        row(
          { kind: "item", match },
          <>
            <span className="ic" style={{ "--c": match.item.tone ?? "var(--mut)" } as CSSProperties}>
              {match.item.icon}
            </span>
            <span>
              <b>
                <Marked text={match.item.label} mark={match.mark} />
              </b>
              <small>{match.item.hint}</small>
            </span>
          </>,
          match.item.id,
        ),
      )}
      {!aiCommand && (result.also.length > 0 || query.trim()) && !all && <span className="gh">Also matches</span>}
      {!aiCommand && result.also.map((match) =>
        row(
          { kind: "item", match },
          <>
            <span className="ic" style={{ "--c": match.item.tone ?? "var(--mut)" } as CSSProperties}>
              {match.item.icon}
            </span>
            <span>
              <b>
                <Marked text={match.item.label} mark={match.mark} />
              </b>
              <small>{match.item.hint}</small>
            </span>
          </>,
          `also-${match.item.id}`,
        ),
      )}
      {askable &&
        !all &&
        row(
          { kind: "ai" },
          <>
            <span className="ic" style={{ "--c": "var(--vio)" } as CSSProperties}>
              ✦
            </span>
            <span>
              <b>
                Ask AI to write <mark>{aiRequest}</mark>
              </b>
              <small>checked by the renderer, with your draft in view</small>
            </span>
          </>,
          "ai",
        )}
      <div className="ed-foot">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd>
        </span>
        <span>
          <kbd>↵</kbd> insert
        </span>
        <span>
          <kbd>⇥</kbd> all {SLASH_ITEMS.length}
        </span>
        {session.aiModel && (
          <span>
            <kbd>ai</kbd> assistant
          </span>
        )}
      </div>
    </Popover>
  );
}

type LinkOption = { kind: "create"; slug: string; label: string } | { kind: "doc"; doc: AdminItem; mark: [number, number] | null };

/** Documents whose title or slug contains the query, with a "create a stub" first when none is it. */
function linkOptions(docs: AdminItem[], query: string): LinkOption[] {
  const q = query.trim().toLowerCase();
  const matches: LinkOption[] = docs
    .filter((doc) => !q || doc.slug.includes(slugify(q)) || doc.title.toLowerCase().includes(q))
    .slice(0, 6)
    .map((doc) => {
      const at = doc.title.toLowerCase().indexOf(q);
      return { kind: "doc", doc, mark: q && at >= 0 ? [at, at + q.length] : null };
    });
  const slug = slugify(q);
  if (slug && !docs.some((doc) => doc.slug === slug)) {
    const label = query.trim().replace(/^\w/, (c) => c.toUpperCase());
    return [{ kind: "create", slug, label }, ...matches];
  }
  return matches;
}

function LinkOptionRow({ option, on, onPick, onHover }: { option: LinkOption; on: boolean; onPick: () => void; onHover: () => void }) {
  return (
    <button type="button" className={`ed-opt${on ? " on" : ""}`} onClick={onPick} onMouseEnter={onHover}>
      {option.kind === "create" ? (
        <>
          <span className="ic" style={{ "--c": "var(--grn)" } as CSSProperties}>
            W
          </span>
          <span>
            <b>{option.label}</b>
            <small>no page yet · create a stub</small>
          </span>
        </>
      ) : (
        <>
          <span className="ic" style={{ "--c": kindColour(option.doc.kind) } as CSSProperties}>
            {option.doc.kind.slice(0, 1).toUpperCase()}
          </span>
          <span>
            <b>
              <Marked text={option.doc.title} mark={option.mark} />
            </b>
            <small>
              {option.doc.kind} · {option.doc.status}
            </small>
          </span>
        </>
      )}
      {on && <kbd>↵</kbd>}
    </button>
  );
}

/** Makes `option` the link: an existing document's slug, or a new draft made for it. */
function linkTo(session: EditorSession, option: LinkOption): { target: string; label: string } {
  if (option.kind === "create") {
    session
      .createStub(option.slug)
      .then(() => session.notify({ icon: "+", tone: "var(--grn)", text: `Created a draft for ⟦${option.slug}⟧` }))
      .catch(() => session.notify({ icon: "!", tone: "var(--bad)", text: `Couldn't create ⟦${option.slug}⟧` }));
    return { target: option.slug, label: option.label };
  }
  return { target: option.doc.slug, label: option.doc.title };
}

/** The `[[` picker: link to a page by name, or create its stub (EditorParts, "Link · and [[wikilink]]"). */
export function WikilinkMenu({ session }: { session: EditorSession }) {
  const { wikilink, editor, docs } = session;
  const query = wikilink?.query ?? "";
  const options = useMemo(() => linkOptions(docs, query), [docs, query]);
  const choose = (index: number) => {
    const option = options[index];
    if (!editor || !wikilink || !option) return;
    const { target, label } = linkTo(session, option);
    editor
      .chain()
      .focus()
      .insertContentAt(wikilink.range, [
        { type: "text", text: label, marks: [{ type: "wikilink", attrs: { target } }] },
        { type: "text", text: " " },
      ])
      .run();
  };
  const [active, setActive] = useMenuKeys(editor?.storage.wikilinkTrigger, options.length, choose);
  if (!wikilink || !wikilink.rect) return null;
  return (
    <Popover anchor={wikilink.rect} keepClear={activeBlockRect(editor)} onClose={() => editor?.commands.focus()} className="ed-link">
      <div className="q">
        [[<b>{query || "page name"}</b>
      </div>
      {options.map((option, index) => (
        <LinkOptionRow key={option.kind === "create" ? "create" : option.doc.slug} option={option} on={active === index} onPick={() => choose(index)} onHover={() => setActive(index)} />
      ))}
      {options.length === 0 && <span className="gh">Type a page name</span>}
      <div className="ed-foot">
        <span>⌘K link</span>
        <span>[[ wiki</span>
      </div>
    </Popover>
  );
}

const looksLikeUrl = (value: string) => /^(https?:\/\/|mailto:|\/|#)/.test(value.trim());

/**
 * ⌘K over a selection: a URL makes a link, anything else searches pages and makes a
 * wikilink (EditorParts, "Link · and [[wikilink]]").
 */
export function LinkPopover({ session, anchor, onClose }: { session: EditorSession; anchor: DOMRect | HTMLElement; onClose: () => void }) {
  const { editor, docs } = session;
  const [value, setValue] = useState(() => String(editor?.getAttributes("link").href ?? ""));
  const [active, setActive] = useState(0);
  const query = value.replace(/^\[\[/, "");
  const options = useMemo(() => (looksLikeUrl(value) ? [] : linkOptions(docs, query)), [docs, value, query]);
  if (!editor) return null;
  const hasLink = editor.isActive("link");

  const apply = () => {
    if (looksLikeUrl(value)) {
      editor.chain().focus().extendMarkRange("link").setLink({ href: value.trim() }).run();
    } else if (options[active]) {
      const { target } = linkTo(session, options[active]);
      editor.chain().focus().unsetLink().setMark("wikilink", { target }).run();
    }
    onClose();
  };

  return (
    <Popover anchor={anchor} onClose={onClose} className="ed-link">
      <input {...fieldProps("url")}
        className="k-inp"
        autoFocus
        aria-label="Link"
        placeholder="https://… or a page name"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            apply();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((index) => (options.length ? (index + step + options.length) % options.length : 0));
          } else if (event.key === "Escape") {
            onClose();
          }
        }}
      />
      {options.map((option, index) => (
        <LinkOptionRow
          key={option.kind === "create" ? "create" : option.doc.slug}
          option={option}
          on={active === index}
          onHover={() => setActive(index)}
          onPick={() => {
            const { target } = linkTo(session, option);
            editor.chain().focus().unsetLink().setMark("wikilink", { target }).run();
            onClose();
          }}
        />
      ))}
      <div className="ed-foot">
        <span>↵ {looksLikeUrl(value) ? "link" : "wikilink"}</span>
        {hasLink && (
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              onClose();
            }}
          >
            Remove link
          </button>
        )}
      </div>
    </Popover>
  );
}
