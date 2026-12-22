"use client";

import type { CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";
import { describeBlock, soleImage } from "../../lib/editor/blocks";
import type { CalloutVariant } from "../../lib/editor/schema";
import { blockRunOf, blocksLabel, countOf } from "../../lib/editor/blockRange";
import { hasCodeWindow } from "../../lib/editor/blockCode";
import { TONE_COLOURS } from "./nodeViews";
import { CodebaseInspector } from "./codebase/CodebaseInspector";
import { BlockAiMenu } from "./BlockAiMenu";
import { BlockSettings, useSelectedBlock } from "./BlockSettings";
import { ConvertField } from "./ConvertField";
import { ExpandIcon } from "./ExpandIcon";
import type { EditorSession } from "./useEditorSession";
import { KeyHint } from "../KeyHint";
import { runAction } from "../../lib/actions/registry";
import type { TurnTarget } from "../../lib/editor/turnTargets";
import { turnBlock } from "./turnBlock";

/** The colour of a block's badge: what the outline and the board use for each kind. */
function badgeColour(node: Node): string {
  switch (node.type.name) {
    case "callout":
      return TONE_COLOURS[(node.attrs.variant as CalloutVariant | null) ?? "note"] ?? "var(--dim)";
    case "aside":
      return "var(--vio)";
    case "codeBlock":
      return "var(--fnc)";
    case "heading":
      return "var(--acc)";
    default:
      return soleImage(node) ? "var(--grn)" : "var(--mut)";
  }
}

/**
 * The Block tab: what the selected block is, its settings, what it can turn into, and the
 * keys that move it (Editor board, right panel "Block").
 */
export function BlockTab({ session }: { session: EditorSession }) {
  const { editor, renderer } = session;
  const selected = useSelectedBlock(editor);
  const together = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const run = e && blockRunOf(e.state.selection);
      return run ? countOf(run) : 0;
    },
  });

  if (!editor || !selected) {
    return <p className="cap">Put the cursor in a block to see its settings.</p>;
  }
  if (together !== null && together > 1) {
    return <p className="cap">{blocksLabel(together)} selected. Click one to see its settings.</p>;
  }
  const { node, pos } = selected;
  const description = describeBlock(node);
  const attrs = node.attrs as Record<string, unknown>;

  const turnInto = (target: TurnTarget) => turnBlock(editor, renderer, pos, target);

  /** A keycap where there is a keyboard, a glyph where there is only a finger. */
  const blockKey = (label: string, key: string, glyph: string, run: () => void, disabled = false) => (
    <button type="button" className="k-btn xs ghost" aria-label={label} disabled={disabled} onClick={run}>
      <KeyHint>{key}</KeyHint>
      <span className="tap" aria-hidden="true">{glyph}</span>
    </button>
  );

  return (
    <div className="ed-ins">
      <div className="ed-ins-head">
        <span className="ic mono" style={{ "--c": badgeColour(node) } as CSSProperties}>
          {description.code}
        </span>
        <div>
          <b>{description.name}</b>
          <div className="cap">
            block {selected.index + 1} of {selected.count}
          </div>
        </div>
      </div>

      <BlockSettings session={session} pos={pos} node={node} />

      {node.type.name === "directive" && attrs.name === "codebase" && (
        <CodebaseInspector source={String(attrs.source ?? "")} commit={(source) => editor.commands.command(({ tr }) => Boolean(tr.setNodeMarkup(pos, undefined, { ...attrs, source })))} />
      )}

      {hasCodeWindow(node) && (
        <div className="k-fld">
          <span className="k-fld-l">Source</span>
          <button type="button" className="k-btn xs ed-ins-code" onClick={() => editor.commands.openCodeWindow(pos)}>
            <ExpandIcon />
            Open the code window
          </button>
        </div>
      )}

      {(node.type.name === "callout" || node.type.name === "aside" || node.type.name === "blockquote") && (
        <div className="k-fld">
          <span className="k-fld-l">Turn into</span>
          <div className="chips">
            {node.type.name !== "aside" && (
              <button className="k-chip sm" type="button" onClick={() => turnInto("aside")}>
                Aside
              </button>
            )}
            {node.type.name !== "blockquote" && (
              <button className="k-chip sm" type="button" onClick={() => turnInto("quote")}>
                Quote
              </button>
            )}
            <button className="k-chip sm" type="button" onClick={() => turnInto("details")}>
              Toggle
            </button>
            <button className="k-chip sm" type="button" onClick={() => turnInto("paragraph")}>
              Paragraph
            </button>
          </div>
        </div>
      )}

      {["bulletList", "orderedList", "directive", "rawBlock", "paragraph", "codeBlock"].includes(node.type.name) && !soleImage(node) && (
        <div id="block-turn-into">
          <ConvertField session={session} pos={pos} node={node} />
        </div>
      )}

      {node.type.name === "table" && (
        <div className="k-fld">
          <span className="k-fld-l">Rows and columns · {description.detail}</span>
          <div className="chips">
            <button className="k-chip sm" type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>
              + row
            </button>
            <button className="k-chip sm" type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}>
              + column
            </button>
            <button className="k-chip sm" type="button" onClick={() => editor.chain().focus().deleteRow().run()}>
              − row
            </button>
            <button className="k-chip sm" type="button" onClick={() => editor.chain().focus().deleteColumn().run()}>
              − column
            </button>
          </div>
        </div>
      )}

      {node.type.name === "directive" && <BlockAiMenu session={session} pos={pos} node={node} />}


      <div className="ly-kv ed-blockacts" style={{ fontSize: 12.5 }}>
        <div>
          <span>Duplicate</span>
          <b>{blockKey("Duplicate the block", "⌘D", "⧉", () => void runAction("editor.duplicateBlock"))}</b>
        </div>
        <div>
          <span>Move</span>
          <b>
            {blockKey("Move the block up", "⌥↑", "↑", () => void runAction("editor.moveBlock", { direction: "up" }), selected.index === 0)}
            {blockKey("Move the block down", "⌥↓", "↓", () => void runAction("editor.moveBlock", { direction: "down" }), selected.index === selected.count - 1)}
          </b>
        </div>
        <div>
          <span>Delete</span>
          <b>{blockKey("Delete the block", "⌫", "Delete", () => void runAction("editor.deleteBlock"))}</b>
        </div>
      </div>
    </div>
  );
}
