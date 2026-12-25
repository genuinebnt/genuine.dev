"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { AI_ACTIONS } from "./FormatStrip";
import { askAboutSelection } from "./askAbout";
import { useAssistantOn } from "../../lib/agent/available";
import { errorDigest } from "../../lib/runnerReport";
import { runnerErrorAt } from "./blockAssist";
import { MAKE_BLOCK_OPTIONS } from "../../lib/editor/compose";
import { CODE_EDITS, CONVERT_LANGUAGES } from "../../lib/editor/codeActions";
import { caretKind } from "../../lib/editor/composeTargets";
import { selectionInfo, type SelectionKind } from "../../lib/editor/selectionActions";
import { TextSelection } from "@tiptap/pm/state";
import { toolById, toolsFor } from "../../lib/editor/tools";
import { runTool } from "./runTool";
import { openFormula } from "./extensions/formulas";
import { ProactiveChip } from "./ProactiveChip";
import { focusField } from "./talk/focusField";
import { codeTask, FIX_ERROR, languageTask, makeTask, rewriteTask, THREE_VERSIONS } from "./talk/itemTasks";
import type { Task } from "./talk/task";
import { TouchAsk } from "./TouchAsk";
import { MenuDivider, MenuGroup, MenuRow } from "../ui/MenuRow";
import { moveInMenu, takeLostFocus } from "../ui/menuFocus";
import { scrollEdges } from "../ui/scrollRoom";
import { SelectionMenu, type SelectionMenuAction, type SelectionMenuExtra } from "../ui/SelectionMenu";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";
import { afterTableAt } from "../../lib/editor/tables";
import { runAction } from "../../lib/actions/registry";
import { blockMark } from "./BlockIcon";
import { onOutsidePress } from "../../lib/outsidePress";

const GAP = 10;
/** Between the bar and a list under it. */
const SUB_MENU_GAP = 12;

const emphasis = (editor: Editor): SelectionMenuAction[] => [
  { id: "bold", label: "Bold", glyph: "B", on: editor.isActive("bold"), onSelect: () => void runAction("editor.toggleMark", { mark: "bold" }) },
  { id: "italic", label: "Italic", glyph: "I", on: editor.isActive("italic"), onSelect: () => void runAction("editor.toggleMark", { mark: "italic" }) },
];

/** The bar with the assistant off (W5): what formatting a selection needs, in the same menu. */
function FormatMenu({ editor }: { editor: Editor }) {
  return (
    <SelectionMenu
      ariaLabel="Format the selection"
      side="above"
      actions={[
        ...emphasis(editor),
        { id: "link", label: "Link", icon: "link", on: editor.isActive("link"), onSelect: () => void runAction("editor.openLink") },
      ]}
      extras={afterTableAt(editor.state.selection.$from) !== null ? [] : [
        { id: "paragraph", label: "Text", icon: "paragraph", onSelect: () => void runAction("editor.setBlockStyle", { style: "paragraph" }) },
        { id: "h2", label: "Heading 2", glyph: "H2", onSelect: () => void runAction("editor.setBlockStyle", { style: "h2" }) },
        { id: "h3", label: "Heading 3", glyph: "H3", onSelect: () => void runAction("editor.setBlockStyle", { style: "h3" }) },
        { id: "quote", label: "Quote", icon: "quote", onSelect: () => void runAction("editor.setBlockStyle", { style: "quote" }) },
        { id: "bullets", label: "List", icon: "bullets", onSelect: () => void runAction("editor.toggleList", { list: "bullet" }) },
        { id: "numbers", label: "Numbered list", glyph: "1.", onSelect: () => void runAction("editor.toggleList", { list: "ordered" }) },
      ]}
    />
  );
}

type Mode = "bar" | "make" | "tools" | "convert";

/** A list under the bar takes the room there is below it, or opens above the bar when there is more there. */
function openSubMenu(menu: HTMLDivElement | null) {
  const bar = menu?.parentElement?.getBoundingClientRect();
  if (!menu || !bar) return;
  const { top, bottom } = scrollEdges(menu);
  const [above, below] = [bar.top - top - 2 * SUB_MENU_GAP, bottom - bar.bottom - 2 * SUB_MENU_GAP];
  const turned = menu.offsetHeight > below && above > below;
  if (turned) menu.dataset.turned = "";
  menu.style.maxHeight = `${Math.round(Math.min(menu.offsetHeight, turned ? above : below))}px`;
  takeLostFocus(menu);
}

/**
 * The tooltip that floats over selected text (Agent board "Editor · selection tooltip", EditorAssist
 * "select anything"). A whole block has its own bar (`BlockBar`) instead. What it offers follows what is selected: words get Ask, the strip's four rewrites, Suggest, Make
 * block and Tools; code gets Explain, Add comments, Add a test, Missing cases, Tighten, Convert and Fix this error. What it asks goes on
 * in the box under the block the words are in. It only appears once the mouse is up and while the editor has the focus.
 * ⌘J opens it from the keyboard. With the assistant off it keeps what needs none: bold, italic, link and turn into.
 */
export function SelectionTooltip({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const panelOn = useAssistantOn();
  const { editor, aiModel, talks } = session;
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<Mode>("bar");
  const [listOpen, setListOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  // ⌘J opens the bar from the keyboard; while it is open the focus is inside it, not in the text.
  const [pinned, setPinned] = useState(false);
  // Esc closes the bar for this selection; a new selection brings it back.
  const [hidden, setHidden] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const phone = usePhoneEditor();

  const selection = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      // A whole block, or table cells, belong to the block's bar; a formula has its own box.
      if (!e || !(e.state.selection instanceof TextSelection) || openFormula(e.state)) return null;
      const info = selectionInfo(e.state.doc, e.state.selection);
      return info && { ...info, focused: e.isFocused, place: caretKind(e.state.doc, info.from), text: info.kind === "text" ? e.state.doc.textBetween(info.from, info.to, " ") : "" };
    },
  });

  useEffect(() => {
    const dom = editor?.view.dom;
    if (!dom) return;
    const down = () => setDragging(true);
    const up = () => setDragging(false);
    dom.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);
    // A finger dragging a selection handle is the same as a held mouse button.
    dom.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      dom.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
      dom.removeEventListener("touchstart", down);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, [editor]);

  const open = Boolean(selection) && !dragging && (Boolean(aiModel) || (!phone && selection?.kind === "text")) && !hidden && (selection?.focused || mode !== "bar" || pinned);

  // A new selection starts from the bar again.
  const from = selection?.from;
  const to = selection?.to;
  useEffect(() => {
    setMode("bar");
    setPinned(false);
    setHidden(false);
  }, [from, to]);

  // ⌘J over a selection takes the focus into the bar; with no selection the workspace has the key.
  const hasSelection = Boolean(selection);
  useEffect(() => {
    if (!editor || !hasSelection || phone) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "j" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      if (!editor.isFocused && !barRef.current?.contains(document.activeElement)) return;
      event.preventDefault();
      event.stopPropagation();
      setMode("bar");
      setPinned(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [editor, hasSelection, phone]);

  // The first action takes the focus when the bar was opened from the keyboard.
  useEffect(() => {
    if (!pinned || !place) return;
    const first = barRef.current?.querySelector<HTMLElement>("button:not(:disabled)");
    if (first && !barRef.current?.contains(document.activeElement)) first.focus();
  }, [pinned, place]);

  // The bar is drawn hidden first so its real size, which wraps on a phone, decides where it goes.
  useLayoutEffect(() => {
    if (!open || !editor || !column || from === undefined || to === undefined) return setPlace(null);
    const bar = barRef.current;
    if (!bar) return;
    const start = editor.view.coordsAtPos(from);
    const columnBox = column.getBoundingClientRect();
    const left = Math.min(Math.max(start.left - columnBox.left, 0), Math.max(columnBox.width - bar.offsetWidth, 0));
    setPlace({ top: start.top - columnBox.top - bar.offsetHeight - GAP, left });
  }, [open, editor, column, from, to, mode]);

  // A press anywhere else closes what the bar has open.
  const submenu = !phone && mode !== "bar";
  useEffect(() => {
    if (!submenu) return;
    return onOutsidePress((target) => Boolean(barRef.current?.contains(target)), () => setMode("bar"));
  }, [submenu]);

  if (!open || !editor || !selection) return null;
  const kind: SelectionKind = selection.kind;
  const range = { from: selection.from, to: selection.to };
  const target = { mode: "replace" as const, ...range };
  const zenText = session.layout.zen !== null && kind === "text";
  const leave = () => {
    setMode("bar");
    setHidden(true);
  };
  /** Opens the box under the block, about the selected words. */
  const openBox = (about?: Parameters<typeof talks.open>[1]) => {
    talks.open(target, about);
    leave();
  };
  const ask = (task: Task) => {
    talks.ask(task, target);
    leave();
  };
  if (phone) return <TouchAsk session={session} column={column} to={range.to} onAsk={() => openBox()} />;
  const keepSelection = (event: React.MouseEvent) => event.preventDefault();
  const closeBar = () => {
    setPinned(false);
    setHidden(true);
    setMode("bar");
    editor.commands.focus();
  };
  // Tab and Shift+Tab go round the actions; Esc gives the focus back to the text with the selection kept.
  const onBarKey = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (mode === "bar") closeBar();
      else setMode("bar");
    } else if (event.key === "Tab") {
      const buttons = Array.from(barRef.current?.querySelectorAll<HTMLElement>(":scope > button:not(:disabled), .sel-menu > button:not(:disabled), .sel-menu > .sel-more-wrap > button, .sel-more button, :scope > .ag-menu button") ?? []);
      const at = buttons.indexOf(document.activeElement as HTMLElement);
      if (at < 0 || buttons.length === 0) return;
      event.preventDefault();
      buttons[(at + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus();
    }
  };
  const toggle = (next: Mode) => setMode(mode === next ? "bar" : next);
  const submenuExtra = (id: Mode, label: string): SelectionMenuExtra => ({ id, label, icon: id === "make" ? "blocks" : id === "convert" ? "code" : "wrench", expanded: mode === id, onSelect: () => toggle(id) });
  const codeEditExtra = (id: string): SelectionMenuExtra[] => {
    const codeEdit = CODE_EDITS.find((entry) => entry.id === id);
    return codeEdit ? [{ id, label: codeEdit.label, icon: "star", onSelect: () => ask(codeTask(id)) }] : [];
  };
  const registryExtra = (id: string, label: string): SelectionMenuExtra[] => {
    const tool = toolById(id);
    return tool ? [{ id, label, icon: "star", onSelect: () => runTool(session, tool, range) }] : [];
  };
  const commonExtras: SelectionMenuExtra[] = [
    { id: "suggest", label: "Suggest", icon: "star", onSelect: () => ask(THREE_VERSIONS) },
    ...(panelOn ? [{ id: "panel", label: "Ask in the assistant", icon: "chat" as const, onSelect: () => (askAboutSelection(session, kind, range, ""), leave()) }] : []),
  ];
  // The shared menu's order (M346): Ask ✦ and Link in the bar; what only the editor does is behind "⋯".
  const actions: SelectionMenuAction[] = [
    { id: "ask", label: "Ask", icon: "star", onSelect: () => (openBox(), focusField(editor)) },
    { id: "link", label: "Link", icon: "link", onSelect: () => void runAction("editor.openLink") },
    // Zen has no formatting strip, so the bar carries it.
    ...(zenText ? emphasis(editor) : []),
  ];
  const extras: SelectionMenuExtra[] =
    kind === "code"
      ? [
          ...registryExtra("explain-code", "Explain"),
          ...codeEditExtra("add-comments"),
          ...registryExtra("add-test", "Add a test"),
          ...registryExtra("state-matrix", "Missing cases"),
          ...codeEditExtra("tighten-code"),
          submenuExtra("convert", "Convert"),
          { id: "fix-error", label: "Fix this error", icon: "bug", onSelect: () => openBox({ wants: { ...FIX_ERROR, line: errorDigest(runnerErrorAt(session, range.from) ?? "") } }) },
          ...commonExtras,
        ]
      : [
          ...(zenText ? [{ id: "code", label: "Inline code", icon: "code" as const, onSelect: () => void runAction("editor.toggleMark", { mark: "code" }) }] : []),
          ...AI_ACTIONS.map((action) => ({ id: action, label: action, icon: "star" as const, onSelect: () => ask(rewriteTask(action)) })),
          ...commonExtras,
          submenuExtra("make", "Make block"),
          submenuExtra("tools", "Tools"),
        ];

  // Each of these took the list's place, so each starts with the way back to it.
  const backToList = (
    <>
      <MenuRow icon="previous" onClick={() => (setMode("bar"), setListOpen(true))}>
        Back
      </MenuRow>
      <MenuDivider />
    </>
  );
  const subMenus = (
    <>
      {mode === "tools" && (
        <div ref={openSubMenu} className="ag-menu" role="menu" aria-label="Tools for this selection" onKeyDown={moveInMenu}>
          {backToList}
          {toolsFor(selection.place, true).map((tool, index, list) => (
            <div key={tool.id}>
              {(index === 0 || list[index - 1].group !== tool.group) && <MenuGroup>{tool.group}</MenuGroup>}
              <MenuRow
                icon="star"
                className={tool.hint ? "told" : undefined}
                note={tool.hint}
                onClick={() => {
                  setMode("bar");
                  runTool(session, tool, range);
                }}
              >
                {tool.label}
              </MenuRow>
            </div>
          ))}
        </div>
      )}
      {mode === "convert" && (
        <div ref={openSubMenu} className="ag-menu" role="menu" aria-label="Convert the code to another language" onKeyDown={moveInMenu}>
          {backToList}
          {CONVERT_LANGUAGES.map((language) => (
            <MenuRow
              key={language}
              icon="star"
              onClick={() => ask(languageTask(language))}
            >
              {language}
            </MenuRow>
          ))}
        </div>
      )}
      {mode === "make" && (
        <div ref={openSubMenu} className="ag-menu" role="menu" aria-label="Make the selection a block" onKeyDown={moveInMenu}>
          {backToList}
          {MAKE_BLOCK_OPTIONS.map((option, index) => (
            <div key={option.item.id}>
              {(index === 0 || MAKE_BLOCK_OPTIONS[index - 1].item.group !== option.item.group) && <MenuGroup>{option.item.group}</MenuGroup>}
              <MenuRow {...blockMark(option.item)} tone={option.item.tone ?? "var(--vio)"} onClick={() => ask(makeTask(option))}>
                {option.item.label}
              </MenuRow>
            </div>
          ))}
        </div>
      )}
    </>
  );

  if (!aiModel) {
    return (
      <div ref={barRef} className="ag-sel" style={{ position: "absolute", zIndex: 7, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" }} onMouseDown={keepSelection} onKeyDown={onBarKey}>
        <FormatMenu editor={editor} />
      </div>
    );
  }

  // The chip waits while the bar is in use: a menu open, the focus inside it, or the author already past it.
  const chip = <ProactiveChip session={session} column={column} selection={{ kind, from: range.from, to: range.to, text: selection.text }} ready={mode === "bar" && !pinned} />;
  const barStyle = { position: "absolute", zIndex: 7, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties;
  return (
    <>
      <div ref={barRef} className="ag-sel" style={barStyle} onMouseDown={keepSelection} onKeyDown={onBarKey}>
        <SelectionMenu actions={actions} extras={extras} ariaLabel="Assistant actions for the selection" side="above" list={{ open: listOpen, onOpen: setListOpen }} />
        {subMenus}
      </div>
      {chip}
    </>
  );
}
