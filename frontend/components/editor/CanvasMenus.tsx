"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { getMarkRange, type Editor, type Range } from "@tiptap/core";
import type { AdminItem } from "../../lib/admin/types";
import { linkAddress } from "../../lib/editor/linkTarget";
import { formLabel, formsFor, lineOf } from "../../lib/editor/pastedLink";
import { matchSlash, SLASH_ITEMS, type InsertItem, type SlashMatch } from "../../lib/editor/blocks";
import { composeActionEffect, composeActionsFor } from "../../lib/editor/compose";
import { blockRangeAt, caretKind, insertTargetAt } from "../../lib/editor/composeTargets";
import type { Tool } from "../../lib/editor/tools";
import { dismissTrigger, type TriggerStorage } from "./extensions/suggestions";
import { giveLinkForm } from "./linkForms";
import { Popover } from "./Popover";
import { runTool } from "./runTool";
import { kindColour } from "./WorkspaceChrome";
import type { EditorSession } from "./useEditorSession";
import { runAction } from "../../lib/actions/registry";

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** The label with the matched span marked, as the board's `<mark>` does. */
export function Marked({ text, mark }: { text: string; mark: [number, number] | null }) {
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
export function useMenuKeys(
  keys: TriggerStorage | undefined,
  count: number,
  choose: (index: number) => void,
  /** A new value (another query, another opening) puts the highlight back on the first row. */
  resetKey: string,
  extra?: (event: KeyboardEvent) => boolean,
) {
  const [picked, setActive] = useState(0);
  // The menu stays mounted between openings, so without this a new list would open on the last one's highlight.
  useEffect(() => setActive(0), [resetKey]);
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

/**
 * Tells a screen reader about a menu that leaves focus in the editor: while it is open the editor names the
 * list it controls and the option the arrow keys are on.
 */
export function useActiveDescendant(editor: Editor | null, listId: string, activeId: string | null) {
  useEffect(() => {
    const dom = editor?.view.dom;
    if (!dom || !activeId) return;
    dom.setAttribute("aria-controls", listId);
    dom.setAttribute("aria-activedescendant", activeId);
    const option = document.getElementById(activeId);
    const list = option?.closest<HTMLElement>('[role="listbox"]');
    // On the first row the group's heading comes back into view with it.
    if (list && option === list.querySelector('[role="option"]')) list.scrollTop = 0;
    else option?.scrollIntoView({ block: "nearest" });
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    };
  }, [editor, listId, activeId]);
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

/** Where `pos` is on screen right now, so a menu typed there stays with it as the page scrolls. */
export function caretRect(editor: Editor, pos: number): DOMRect {
  const box = editor.view.coordsAtPos(Math.min(pos, editor.state.doc.content.size));
  return new DOMRect(box.left, box.top, 0, box.bottom - box.top);
}

/** The on-screen box of the top-level block holding the caret, so a menu can open past it. */
function activeBlockRect(editor: EditorSession["editor"]): DOMRect | null {
  if (!editor) return null;
  const { $from } = editor.state.selection;
  if ($from.depth < 1) return null;
  const dom = editor.view.nodeDOM($from.before(1));
  return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
}

type SlashOption = { kind: "item"; match: SlashMatch } | { kind: "ai" } | { kind: "action"; tool: Tool };

/** `/ai` on its own lists what the assistant can do for the block you are in; text after it is a request, and the first choice. */
const AI_COMMAND = /^ai(?:\s+(.*))?$/i;

/**
 * The `/` menu: the best-matching group in full, other matches below, and "Ask AI to write"
 * the thing typed (Editor board, `.ed-slash`). Tab shows every block.
 */
export function SlashMenu({ session }: { session: EditorSession }) {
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
  const actions = useMemo(() => {
    if (!aiCommand || !editor || !slash) return [];
    const block = blockRangeAt(editor.state.doc, slash.range.from);
    const drawing = Boolean(block && editor.state.doc.textBetween(block.from, block.to).includes("<svg"));
    const asked = aiRequest.toLowerCase();
    return composeActionsFor(kind, drawing).filter((tool) => tool.label.toLowerCase().includes(asked));
  }, [aiCommand, aiRequest, editor, slash, kind]);
  // A block cannot be inserted inside code, so there the menu is the assistant alone.
  const matches = useMemo(() => (aiCommand || kind === "code" ? { group: result.group, best: [], also: [] } : result), [aiCommand, kind, result]);
  const askable = Boolean(session.aiModel) && aiRequest.length > 0;
  const options: SlashOption[] = useMemo(
    () => {
      const ask: SlashOption[] = askable && !all ? [{ kind: "ai" }] : [];
      const listed: SlashOption[] = [
        ...actions.map((tool): SlashOption => ({ kind: "action", tool })),
        ...[...matches.best, ...matches.also].map((match): SlashOption => ({ kind: "item", match })),
      ];
      return aiCommand ? [...ask, ...listed] : [...listed, ...ask];
    },
    [aiCommand, actions, matches, askable, all],
  );

  /** Clears what was typed and says where an answer should go. */
  const clearTrigger = () => {
    if (!editor || !slash) return null;
    const range = triggerRange(session, slash.range);
    editor.chain().focus().deleteRange(range).run();
    // The paragraph held only the trigger, so it is gone and the answer takes its place.
    return range.from !== slash.range.from ? range.from : null;
  };
  const askAssistant = (instruction: string) => {
    if (!editor || !slash) return;
    const replacedAt = clearTrigger();
    const at = replacedAt ?? editor.state.selection.from;
    const target = replacedAt !== null ? ({ mode: "insert", from: at, to: at } as const) : insertTargetAt(editor.state.doc, at);
    void session.composer.run(instruction, target);
  };
  /** A registry tool decides for itself where its answer goes, so only the typed text is taken away: an emptied line stays. */
  const runAssistantTool = (tool: Tool) => {
    if (!editor || !slash) return;
    editor.chain().focus().deleteRange(slash.range).run();
    runTool(session, tool);
  };

  const insert = async (item: InsertItem | null) => {
    if (!editor || !slash) return;
    const range = triggerRange(session, slash.range);
    if (item) {
      // The typed "/query" gives way to the block it chose.
      runAction("editor.insertItem", { item: item.id, ...range });
      return;
    }
    askAssistant(aiRequest);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    if (option.kind === "action") runAssistantTool(option.tool);
    else void insert(option.kind === "item" ? option.match.item : null);
  };
  const [active, setActive] = useMenuKeys(editor?.storage.slashTrigger, options.length, choose, slash === null ? "" : `/${query}`, (event) => {
    if (event.key !== "Tab" || aiCommand || kind === "code") return false;
    setAll(true);
    return true;
  });
  const listId = useId();
  // In code with no assistant there is nothing to offer, so no menu gets in the way of typing.
  const open = Boolean(slash?.rect) && !(kind === "code" && !session.aiModel);
  useActiveDescendant(editor, listId, open && options.length > 0 ? `${listId}-${active}` : null);

  if (!editor || !open || !slash?.rect) return null;
  // A query narrows the list to a group or two; this is the way back to the rest (Tab, or a tap).
  const canShowAll = !all && query !== "" && !aiCommand && kind !== "code";
  let index = -1;
  const row = (option: SlashOption, hint: ReactNode, key: string) => {
    index += 1;
    const at = index;
    return (
      <button key={key} id={`${listId}-${at}`} type="button" role="option" aria-selected={active === at} tabIndex={-1} className={`ed-opt${active === at ? " on" : ""}`} onMouseMove={() => active !== at && setActive(at)} onClick={() => choose(at)}>
        {hint}
        {active === at && <kbd aria-hidden="true">↵</kbd>}
      </button>
    );
  };
  const askRow = () =>
    askable &&
    !all &&
    row(
      { kind: "ai" },
      <>
        <span className="ic" style={{ "--c": "var(--vio)" } as CSSProperties} aria-hidden="true">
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
    );

  /** A headed run of options; the heading names the group for a screen reader. */
  const group = (key: string, heading: ReactNode, rows: ReactNode) => (
    <div role="group" aria-labelledby={`${listId}-${key}`} className="ed-grp">
      <span className="gh" id={`${listId}-${key}`} role="presentation">
        {heading}
      </span>
      {rows}
    </div>
  );
  const itemRow = (match: SlashMatch, key: string) =>
    row(
      { kind: "item", match },
      <>
        <span className="ic" style={{ "--c": match.item.tone ?? "var(--mut)" } as CSSProperties} aria-hidden="true">
          {match.item.icon}
        </span>
        <span>
          <b>
            <Marked text={match.item.label} mark={match.mark} />
          </b>
          <small>{match.item.hint}</small>
        </span>
      </>,
      key,
    );

  return (
    <Popover anchor={() => caretRect(editor, slash.range.from)} keepClear={() => activeBlockRect(editor)} onClose={() => dismissTrigger(editor, "slashTrigger")} className="ed-slash">
      <div className="q">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        {aiCommand ? "Assistant" : "Insert block"}{query && !all ? <> · <b>{query}</b></> : ""}
        <kbd style={{ marginLeft: "auto" }}>esc</kbd>
      </div>
      {options.length === 0 && <span className="gh">Nothing matches “{query}”</span>}
      <span className="ed-sr" role="status">
        {options.length === 0 ? "No choices" : `${options.length} ${options.length === 1 ? "choice" : "choices"}`}
      </span>
      <div role="listbox" id={listId} aria-label={aiCommand ? "Assistant actions" : "Blocks"} className="ed-grp" data-scroll="">
        {aiCommand && askRow()}
        {actions.length > 0 &&
          group(
            "actions",
            kind === "empty" ? "On this line" : "On this block",
            actions.map((tool) =>
              row(
                { kind: "action", tool },
                <>
                  <span className="ic" style={{ "--c": "var(--vio)" } as CSSProperties} aria-hidden="true">
                    ✦
                  </span>
                  <span>
                    <b>{tool.label}</b>
                    <small>{[composeActionEffect(tool), tool.hint].filter(Boolean).join(" · ")}</small>
                  </span>
                </>,
                `action-${tool.id}`,
              ),
            ),
          )}
        {matches.best.length > 0 && group("best", all || !query ? "All blocks" : matches.group, matches.best.map((match) => itemRow(match, match.item.id)))}
        {matches.also.length > 0 && !all && group("also", "Also matches", matches.also.map((match) => itemRow(match, `also-${match.item.id}`)))}
        {!aiCommand && askRow()}
      </div>
      <div className="ed-foot">
        <span data-keys="">
          <kbd>↑</kbd> <kbd>↓</kbd>
        </span>
        <span data-keys="">
          <kbd>↵</kbd> {aiCommand ? "run" : "insert"}
        </span>
        {canShowAll && (
          <button type="button" className="all" tabIndex={-1} onClick={() => setAll(true)}>
            <kbd>⇥</kbd> all {SLASH_ITEMS.length}
          </button>
        )}
        {session.aiModel && (
          <span data-keys="">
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

function LinkOptionRow({ id, option, on, onPick, onHover }: { id: string; option: LinkOption; on: boolean; onPick: () => void; onHover: () => void }) {
  return (
    <button id={id} type="button" role="option" aria-selected={on} tabIndex={-1} className={`ed-opt${on ? " on" : ""}`} onClick={onPick} onMouseMove={onHover}>
      {option.kind === "create" ? (
        <>
          <span className="ic" style={{ "--c": "var(--grn)" } as CSSProperties} aria-hidden="true">
            W
          </span>
          <span>
            <b>{option.label}</b>
            <small>no page yet · create a stub</small>
          </span>
        </>
      ) : (
        <>
          <span className="ic" style={{ "--c": kindColour(option.doc.kind) } as CSSProperties} aria-hidden="true">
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
  const [active, setActive] = useMenuKeys(editor?.storage.wikilinkTrigger, options.length, choose, wikilink === null ? "" : `[[${query}`);
  const listId = useId();
  const open = Boolean(wikilink?.rect);
  useActiveDescendant(editor, listId, open && options.length > 0 ? `${listId}-${active}` : null);
  if (!editor || !wikilink || !wikilink.rect) return null;
  return (
    <Popover anchor={() => caretRect(editor, wikilink.range.from)} keepClear={() => activeBlockRect(editor)} onClose={() => dismissTrigger(editor, "wikilinkTrigger")} className="ed-link">
      <div className="q">
        [[<b>{query || "page name"}</b>
      </div>
      <div role="listbox" id={listId} aria-label="Pages" className="ed-grp" data-scroll="">
        {options.map((option, index) => (
          <LinkOptionRow id={`${listId}-${index}`} key={option.kind === "create" ? "create" : option.doc.slug} option={option} on={active === index} onPick={() => choose(index)} onHover={() => setActive(index)} />
        ))}
      </div>
      {options.length === 0 && <span className="gh">Type a page name</span>}
      <div className="ed-foot">
        <span>⌘K link</span>
        <span>[[ wiki</span>
      </div>
    </Popover>
  );
}

/** What the link box opens with: the address or the page the cursor's text already points at. */
function linkedTo(editor: Editor | null): string {
  return String(editor?.getAttributes("link").href ?? editor?.getAttributes("wikilink").target ?? "");
}

/** The web link the cursor is in, the whole of it. */
function linkAround(editor: Editor): { from: number; to: number; url: string } | null {
  const range = getMarkRange(editor.state.selection.$from, editor.schema.marks.link);
  return range ? { from: range.from, to: range.to, url: String(editor.getAttributes("link").href ?? "") } : null;
}

/** Takes away whichever link the cursor is in, the whole of it and not only the selected part. */
function unlink(editor: Editor) {
  for (const mark of ["link", "wikilink"]) {
    if (editor.isActive(mark)) editor.chain().extendMarkRange(mark).unsetMark(mark).run();
  }
}

/** Puts `mark` on the selection in place of any link there; with nothing selected or linked, `text` goes in as the link. */
function setLinkMark(editor: Editor, mark: { type: "link" | "wikilink"; attrs: Record<string, string> }, text: string) {
  unlink(editor);
  if (editor.state.selection.empty) {
    editor.chain().focus().insertContent({ type: "text", text, marks: [mark] }).run();
    return;
  }
  editor.chain().focus().unsetMark("link").unsetMark("wikilink").setMark(mark.type, mark.attrs).run();
}

/**
 * ⌘K over a selection: a URL makes a link, anything else searches pages and makes a
 * wikilink (EditorParts, "Link · and [[wikilink]]").
 */
export function LinkPopover({ session, anchor, onClose }: { session: EditorSession; anchor: DOMRect | HTMLElement; onClose: () => void }) {
  const { editor, docs } = session;
  const [value, setValue] = useState(() => linkedTo(editor));
  const [active, setActive] = useState(0);
  const query = value.replace(/^\[\[/, "");
  const url = linkAddress(value);
  const options = useMemo(() => (url ? [] : linkOptions(docs, query)), [docs, url, query]);
  const listId = useId();
  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [listId, active]);
  if (!editor) return null;
  const hasLink = editor.isActive("link") || editor.isActive("wikilink");

  // What the link could be instead, as when an address is pasted, for as long as the box holds that link.
  const link = url ? linkAround(editor) : null;
  const forms = link && link.url === url && /^https?:/.test(url) ? formsFor(url, lineOf(editor.state, link) !== null).filter((form) => form !== "keep") : [];

  /** Back to the text, where the writer was before the box opened. */
  const close = () => {
    editor.commands.focus();
    onClose();
  };
  const linkPage = (option: LinkOption) => {
    const { target, label } = linkTo(session, option);
    setLinkMark(editor, { type: "wikilink", attrs: { target } }, label);
    close();
  };
  const apply = () => {
    if (url) {
      setLinkMark(editor, { type: "link", attrs: { href: url } }, value.trim());
      close();
    } else if (options[active]) linkPage(options[active]);
  };

  return (
    <Popover anchor={anchor} onClose={onClose} className="ed-link">
      <input {...fieldProps("url")}
        className="k-inp"
        autoFocus
        role="combobox"
        aria-label="Link"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-activedescendant={options.length > 0 ? `${listId}-${active}` : undefined}
        placeholder="https://… or a page name"
        value={value}
        // Selected, so typing replaces the old address and an arrow key keeps it to edit.
        onFocus={(event) => event.currentTarget.select()}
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
            event.preventDefault();
            close();
          }
        }}
      />
      <div role="listbox" id={listId} aria-label="Pages" className="ed-grp" data-scroll="">
        {options.map((option, index) => (
          <LinkOptionRow key={option.kind === "create" ? "create" : option.doc.slug} id={`${listId}-${index}`} option={option} on={active === index} onHover={() => setActive(index)} onPick={() => linkPage(option)} />
        ))}
      </div>
      {link && forms.length > 0 && (
        <div className="ed-link-as" role="group" aria-label="Show it as">
          <span>Show it as</span>
          {forms.map((form) => (
            <button
              key={form}
              type="button"
              className="k-chip sm"
              onClick={() => {
                editor.commands.askLink(link);
                close();
                void giveLinkForm(session, editor, form);
              }}
            >
              {formLabel(form, url!)}
            </button>
          ))}
        </div>
      )}
      <div className="ed-foot">
        <span>↵ {url ? "link" : "wikilink"}</span>
        {hasLink && (
          <button
            type="button"
            onClick={() => {
              unlink(editor);
              close();
            }}
          >
            Remove link
          </button>
        )}
      </div>
    </Popover>
  );
}
