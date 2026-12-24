"use client";

import { NodeSelection } from "@tiptap/pm/state";
import { runAction } from "../../lib/actions/registry";
import { useAssistantOn } from "../../lib/agent/available";
import { blockRunOf, blocksLabel, countOf, holdsBlock } from "../../lib/editor/blockRange";
import { quoteOf } from "../../lib/editor/rewriteTargets";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import { TURN_LABELS, turnTargets } from "../../lib/editor/turnTargets";
import { askAboutSelection } from "./askAbout";
import { fixDirectiveArguments } from "./blockAssist";
import { hasBlockSettings } from "./BlockSettings";
import { convertibleFrom } from "./ConvertField";
import { MenuDivider, MenuGroup, MenuRow } from "../ui/MenuRow";
import { Popover } from "./Popover";
import { TURN_MARKS, TYPED_MARKS } from "./turnMarks";
import { canStandAbreast, putSideBySide, turnBlock } from "./turnBlock";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";

/** Where an open block menu belongs: the block it acts on, and the handle or point it hangs from. */
export type BlockMenuAt = {
  pos: number;
  anchor: HTMLElement | (() => DOMRect | null);
  /** Opened from the block's bar, which already has Turn into, Ask and Delete. */
  fromBar?: boolean;
};

const ASK_KINDS: Record<string, SelectionKind> = { codeBlock: "code", table: "table", callout: "directive", aside: "directive", directive: "directive", rawBlock: "directive" };

/**
 * The menu of one block, opened from its drag handle, by right-clicking it or from "⋯" on its bar (board "Editor": "Drag or
 * open block menu"). Turn into, move, duplicate, delete, ask the assistant, and the way to the block's settings.
 */
export function BlockMenu({ session, at, onClose }: { session: EditorSession; at: BlockMenuAt; onClose: () => void }) {
  const { editor, renderer, aiModel } = session;
  const assistantOn = useAssistantOn();
  const phone = usePhoneEditor();
  const node = editor?.state.doc.nodeAt(at.pos);
  if (!editor || !node) return null;
  // Opened on one of several blocks selected together, it acts on them all, and leaves out what one block alone can do.
  const together = holdsBlock(editor.state.selection, at.pos);
  const run = together ? blockRunOf(editor.state.selection) : null;
  const index = editor.state.doc.resolve(at.pos).index(0);
  const [first, last] = run ? [run.first, run.last] : [index, index];
  const range = run ? { from: run.from, to: run.to } : { from: at.pos, to: at.pos + node.nodeSize };
  // The bar has these already, and several blocks have no shape in common to turn into.
  const shapes = !at.fromBar && !run;
  const targets = shapes ? turnTargets(node) : [];
  const convertible = shapes && convertibleFrom(session, node) !== null;
  const canAsk = !at.fromBar && assistantOn && Boolean(aiModel) && quoteOf(editor.state.doc, range.from, range.to).trim() !== "";
  // A phone has a sheet for the settings alone; the panel also says what the block is and what it can become.
  const hasSettings = !run && (!phone || hasBlockSettings(node));

  /** Closes first: the choice edits the document, and the menu's position in it would be stale. */
  const choose = (act: () => void) => () => {
    onClose();
    if (run) editor.view.focus();
    else editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at.pos)));
    act();
  };
  const settings = () => void runAction("editor.openPanel", { panel: "block" });

  return (
    <Popover anchor={at.anchor} onClose={onClose} className="ed-list ed-blockmenu" menu="Block menu">
      {(targets.length > 0 || convertible) && <MenuGroup>Turn into</MenuGroup>}
      {targets.map((target) => (
        <MenuRow key={target} {...TURN_MARKS[target]} note={phone ? undefined : TYPED_MARKS[target]} onClick={choose(() => turnBlock(editor, renderer, at.pos, target))}>
          {TURN_LABELS[target]}
        </MenuRow>
      ))}
      {convertible && (
        <MenuRow icon="more" onClick={choose(settings)}>
          More shapes…
        </MenuRow>
      )}
      {run && <MenuGroup>{blocksLabel(countOf(run))}</MenuGroup>}
      {run && canStandAbreast(run) && (
        <MenuRow icon="sideBySide" onClick={choose(() => putSideBySide(editor, renderer, run))}>
          Put side by side
        </MenuRow>
      )}
      <MenuDivider />
      {!run && node.type.name === "directive" && (
        <MenuRow icon="wrench" onClick={choose(() => fixDirectiveArguments(session, at.pos))}>
          Fix its arguments
        </MenuRow>
      )}
      <MenuRow icon="up" keys="⌥↑" disabled={first === 0} onClick={choose(() => void runAction("editor.moveBlock", { direction: "up" }))}>
        Move up
      </MenuRow>
      <MenuRow icon="down" keys="⌥↓" disabled={last === editor.state.doc.childCount - 1} onClick={choose(() => void runAction("editor.moveBlock", { direction: "down" }))}>
        Move down
      </MenuRow>
      <MenuRow icon="duplicate" keys="⌘D" onClick={choose(() => void runAction("editor.duplicateBlock"))}>
        Duplicate
      </MenuRow>
      <MenuDivider />
      {canAsk && (
        <MenuRow icon="star" onClick={choose(() => askAboutSelection(session, (!run && ASK_KINDS[node.type.name]) || "text", range, ""))}>
          Ask the assistant
        </MenuRow>
      )}
      {hasSettings && (
        <MenuRow icon="settings" onClick={choose(settings)}>
          Block settings
        </MenuRow>
      )}
      <MenuDivider />
      {!at.fromBar && (
        <MenuRow icon="bin" bad onClick={choose(() => void runAction("editor.deleteBlock"))}>
          Delete
        </MenuRow>
      )}
    </Popover>
  );
}
