"use client";

import { useEditorState, type NodeViewProps } from "@tiptap/react";
import { useMemo } from "react";
import { fencedCode, linePart, lineOf, withAdded } from "../../../lib/editor/askCode";
import { askPrompt, lineSuggestions } from "../../../lib/editor/askKinds";
import { blockBody } from "../../../lib/editor/askLines";
import { runAction } from "../../../lib/actions/registry";
import { drawingAskAt } from "../extensions/drawingAsk";
import { Rendered } from "../Rendered";
import { DrawingAskBox } from "./DrawingAskBox";
import { ProposedCode } from "./ProposedCode";
import { useAskPlace } from "./useAskPlace";
import { CODE, nounOfBlock, useDrawingAsk, type DrawingSource } from "./useDrawingAsk";

/**
 * Asking about a code block by its lines: the line that was tapped, the code as proposed (drawn in place of the live one, its new lines
 * marked) and the ask box to put under it.
 */
export function useCodeAsk({ node, editor, getPos }: Pick<NodeViewProps, "node" | "editor" | "getPos">) {
  const drawing: DrawingSource = useMemo(() => ({ name: CODE, source: fencedCode(node) }), [node]);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const asking = drawingAskAt(e.state);
      const open = asking !== null && asking.pos === getPos();
      return { open, part: open ? asking.part : null };
    },
  });
  const write = ({ source }: DrawingSource) => {
    const pos = getPos();
    if (pos !== undefined) runAction("editor.setBlock", { pos, code: blockBody(source) });
  };
  const ask = useDrawingAsk({ editor, getPos, drawing, write });
  const { phase, preview } = ask;
  const { pick, tap, close, settled } = useAskPlace(editor, getPos, { ask, ...state });

  const line = lineOf(state.part, node.textContent.split("\n").length);
  const part = useMemo(() => (line === null ? null : linePart(line)), [line]);
  const suggestions = useMemo(() => lineSuggestions(CODE, drawing.source, "", part), [drawing.source, part]);
  const proposed = preview && !(phase.name === "ready" && phase.before) ? preview : null;

  return {
    line,
    tapLine: (tapped: number) => tap(linePart(tapped).id, matchMedia("(pointer: fine)").matches),
    proposal: proposed && phase.name === "ready" && phase.proposal.becomes ? <Rendered markdown={proposed.block} interactive proposed /> : proposed && <ProposedCode block={withAdded(proposed.block, proposed.fresh)} language={String(node.attrs.language ?? "")} />,
    box: (state.open || phase.name !== "idle") && (
      <DrawingAskBox
        ask={settled}
        noun={nounOfBlock(drawing)}
        prompt={askPrompt(CODE)}
        suggestions={suggestions}
        recipe={null}
        parts={part ? [part] : []}
        part={part}
        source={drawing.source}
        onPick={pick}
        onTool={(tool) => {
          const pos = getPos();
          // The tool's own card comes up at the end of the block, where the box is.
          editor.commands.closeDrawingAsk();
          if (pos !== undefined) editor.storage.bridge.codeTool(tool, pos, line);
        }}
        onClose={close}
      />
    ),
  };
}
