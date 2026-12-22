"use client";

import { NodeSelection } from "@tiptap/pm/state";
import { runAction } from "../../lib/actions/registry";
import { useAssistantOn } from "../../lib/agent/available";
import { quoteOf } from "../../lib/editor/rewriteTargets";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import { TURN_LABELS, turnTargets } from "../../lib/editor/turnTargets";
import { askAboutSelection } from "./askAbout";
import { fixDirectiveArguments } from "./blockAssist";
import { convertibleFrom } from "./ConvertField";
import { Popover } from "./Popover";
import { turnBlock } from "./turnBlock";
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
  // A phone has no Block panel for the settings to open in.
  const phone = usePhoneEditor();
  const node = editor?.state.doc.nodeAt(at.pos);
  if (!editor || !node) return null;
  const index = editor.state.doc.resolve(at.pos).index(0);
  const range = { from: at.pos, to: at.pos + node.nodeSize };
  const targets = at.fromBar ? [] : turnTargets(node);
  const convertible = !at.fromBar && convertibleFrom(session, node) !== null;
  const canAsk = !at.fromBar && assistantOn && Boolean(aiModel) && quoteOf(editor.state.doc, range.from, range.to).trim() !== "";

  /** Closes first: the choice edits the document, and the menu's position in it would be stale. */
  const choose = (act: () => void) => () => {
    onClose();
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at.pos)));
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
      {(targets.length > 0 || convertible) && <hr />}
      {node.type.name === "directive" && (
        <button type="button" role="menuitem" onClick={choose(() => fixDirectiveArguments(session, at.pos))}>
          Fix its arguments
        </button>
      )}
      <button type="button" role="menuitem" disabled={index === 0} onClick={choose(() => void runAction("editor.moveBlock", { direction: "up" }))}>
        Move up<kbd>⌥↑</kbd>
      </button>
      <button type="button" role="menuitem" disabled={index === editor.state.doc.childCount - 1} onClick={choose(() => void runAction("editor.moveBlock", { direction: "down" }))}>
        Move down<kbd>⌥↓</kbd>
      </button>
      <button type="button" role="menuitem" onClick={choose(() => void runAction("editor.duplicateBlock"))}>
        Duplicate<kbd>⌘D</kbd>
      </button>
      {!at.fromBar && (
        <button type="button" role="menuitem" className="bad" onClick={choose(() => void runAction("editor.deleteBlock"))}>
          Delete
        </button>
      )}
      {(canAsk || !phone) && <hr />}
      {canAsk && (
        <button type="button" role="menuitem" onClick={choose(() => askAboutSelection(session, ASK_KINDS[node.type.name] ?? "text", range, ""))}>
          Ask ✦
        </button>
      )}
      {!phone && (
        <button type="button" role="menuitem" onClick={choose(settings)}>
          Block settings
        </button>
      )}
    </Popover>
  );
}
