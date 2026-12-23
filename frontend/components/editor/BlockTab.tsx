"use client";

import type { CSSProperties, ReactNode } from "react";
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
import { ConvertField, convertibleFrom } from "./ConvertField";
import { ExpandIcon } from "./ExpandIcon";
import type { EditorSession } from "./useEditorSession";
import { runAction } from "../../lib/actions/registry";
import { TURN_LABELS, turnTargets } from "../../lib/editor/turnTargets";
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
 * The Block tab: what the selected block is, its settings, what it can turn into, and what
 * moves, copies and removes it (Editor board, right panel "Block").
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

  const targets = turnTargets(node);
  const last = selected.index === selected.count - 1;

  return (
    <div className="ed-ins">
      <div className="ed-ins-head">
        <span className="ic mono" style={{ "--c": badgeColour(node) } as CSSProperties}>
          {description.code}
        </span>
        <div>
          <b>{description.name}</b>
          <small>
            {selected.index + 1} of {selected.count}
          </small>
        </div>
        <div className="ed-ins-acts" role="group" aria-label="This block">
          <BlockAct label="Move up" keys="⌥↑" disabled={selected.index === 0} onClick={() => void runAction("editor.moveBlock", { direction: "up" })}>
            <path d="M8 13V3.5M4 7.5l4-4 4 4" />
          </BlockAct>
          <BlockAct label="Move down" keys="⌥↓" disabled={last} onClick={() => void runAction("editor.moveBlock", { direction: "down" })}>
            <path d="M8 3v9.5M4 8.5l4 4 4-4" />
          </BlockAct>
          <BlockAct label="Duplicate" keys="⌘D" onClick={() => void runAction("editor.duplicateBlock")}>
            <path d="M6 6h7.5v7.5H6zM3.5 10H2.5V2.5H10v1" />
          </BlockAct>
          <BlockAct label="Delete" keys="⌫" bad onClick={() => void runAction("editor.deleteBlock")}>
            <path d="M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.5 9h6l.5-9" />
          </BlockAct>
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

      {targets.length > 0 && (
        <div className="k-fld">
          <span className="k-fld-l">Turn into</span>
          <div className="chips" data-cloud="">
            {targets.map((target) => (
              <button key={target} className="k-chip sm" type="button" onClick={() => turnBlock(editor, renderer, pos, target)}>
                {TURN_LABELS[target]}
              </button>
            ))}
          </div>
        </div>
      )}
      {convertibleFrom(session, node) !== null && <ConvertField key={`turn-${pos}`} session={session} pos={pos} node={node} label={targets.length > 0 ? "Or another block" : "Turn into"} />}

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

      {node.type.name === "directive" && <BlockAiMenu key={`ask-${pos}`} session={session} pos={pos} node={node} />}
    </div>
  );
}

/** One thing to do with the whole block, at the end of its name. */
function BlockAct({ label, keys, bad = false, disabled = false, onClick, children }: { label: string; keys: string; bad?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={bad ? "bad" : undefined} aria-label={`${label} the block`} data-tip={`${label} ${keys}`} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}
