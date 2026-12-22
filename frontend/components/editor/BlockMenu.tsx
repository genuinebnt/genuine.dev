"use client";

import { NodeSelection } from "@tiptap/pm/state";
import { runAction } from "../../lib/actions/registry";
import { useAssistantOn } from "../../lib/agent/available";
import { blockRunOf, holdsBlock } from "../../lib/editor/blockRange";
import { quoteOf } from "../../lib/editor/rewriteTargets";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import { TURN_LABELS, turnTargets } from "../../lib/editor/turnTargets";
import { askAboutSelection } from "./askAbout";
import { blocksLabel, countOf } from "./BlockRunBar";
import { convertibleFrom } from "./ConvertField";
import { Popover } from "./Popover";
import { turnBlock } from "./turnBlock";
import type { EditorSession } from "./useEditorSession";

/** Where an open block menu belongs: the block it acts on, and the handle or point it hangs from. */
export type BlockMenuAt = { pos: number; anchor: HTMLElement | (() => DOMRect | null) };

const ASK_KINDS: Record<string, SelectionKind> = { codeBlock: "code", table: "table", callout: "directive", aside: "directive", directive: "directive", rawBlock: "directive" };

/**
 * The menu of one block, opened from its drag handle or by right-clicking it (board "Editor": "Drag or open block
 * menu"). Turn into, move, duplicate, delete, ask the assistant, and the way to the block's settings.
 */
export function BlockMenu({ session, at, onClose }: { session: EditorSession; at: BlockMenuAt; onClose: () => void }) {
  const { editor, renderer, aiModel } = session;
  const assistantOn = useAssistantOn();
  const node = editor?.state.doc.nodeAt(at.pos);
  if (!editor || !node) return null;
  // Opened on one of several blocks selected together, it acts on them all, and leaves out what one block alone can do.
  const together = holdsBlock(editor.state.selection, at.pos);
  const run = together ? blockRunOf(editor.state.selection) : null;
  const index = editor.state.doc.resolve(at.pos).index(0);
  const [first, last] = run ? [run.first, run.last] : [index, index];
  const range = run ? { from: run.from, to: run.to } : { from: at.pos, to: at.pos + node.nodeSize };
  const targets = run ? [] : turnTargets(node);
  const convertible = !run && convertibleFrom(session, node) !== null;
  const canAsk = assistantOn && Boolean(aiModel) && quoteOf(editor.state.doc, range.from, range.to).trim() !== "";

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
      {(targets.length > 0 || convertible) && <div className="mg">Turn into</div>}
      {targets.map((target) => (
        <button key={target} type="button" role="menuitem" onClick={choose(() => turnBlock(editor, renderer, at.pos, target))}>
          {TURN_LABELS[target]}
        </button>
      ))}
      {convertible && (
        <button type="button" role="menuitem" onClick={choose(settings)}>
          More shapes…
        </button>
      )}
      {run ? <div className="mg">{blocksLabel(countOf(run))}</div> : <hr />}
      <button type="button" role="menuitem" disabled={first === 0} onClick={choose(() => void runAction("editor.moveBlock", { direction: "up" }))}>
        Move up<kbd>⌥↑</kbd>
      </button>
      <button type="button" role="menuitem" disabled={last === editor.state.doc.childCount - 1} onClick={choose(() => void runAction("editor.moveBlock", { direction: "down" }))}>
        Move down<kbd>⌥↓</kbd>
      </button>
      <button type="button" role="menuitem" onClick={choose(() => void runAction("editor.duplicateBlock"))}>
        Duplicate<kbd>⌘D</kbd>
      </button>
      <button type="button" role="menuitem" className="bad" onClick={choose(() => void runAction("editor.deleteBlock"))}>
        Delete
      </button>
      {(canAsk || !run) && <hr />}
      {canAsk && (
        <button type="button" role="menuitem" onClick={choose(() => askAboutSelection(session, (!run && ASK_KINDS[node.type.name]) || "text", range, ""))}>
          Ask ✦
        </button>
      )}
      {!run && (
        <button type="button" role="menuitem" onClick={choose(settings)}>
          Block settings
        </button>
      )}
    </Popover>
  );
}
