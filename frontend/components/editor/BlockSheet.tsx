"use client";

import { useEffect } from "react";
import { describeBlock } from "../../lib/editor/blocks";
import Sheet from "../ui/Sheet";
import { BlockSettings, useSelectedBlock } from "./BlockSettings";
import type { EditorSession } from "./useEditorSession";

/** The selected block's settings on a phone, which has no Block tab: a sheet under the block, so each change is seen as it is made. */
export function BlockSheet({ session, open, onClose }: { session: EditorSession; open: boolean; onClose: () => void }) {
  const { editor } = session;
  const selected = useSelectedBlock(editor);
  const pos = selected?.pos;

  // The sheet covers the lower part of the screen; the block goes to what is left above it.
  useEffect(() => {
    const block = open && pos !== undefined ? editor?.view.nodeDOM(pos) : null;
    if (block instanceof HTMLElement) block.scrollIntoView({ block: "start" });
    // Only when it opens: the block may grow or move while it is being changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const title = `${selected ? describeBlock(selected.node).name : "Block"} settings`;
  const head = (
    <div className="k-sheet-h">
      <h2>{title}</h2>
      <button type="button" className="k-btn xs ed-bset-done" onClick={onClose}>
        Done
      </button>
    </div>
  );
  return (
    <Sheet open={open && selected !== null} onClose={onClose} title={title} head={head} className="ed-bset" tile="editor-block-sheet">
      {selected && <BlockSettings session={session} pos={selected.pos} node={selected.node} />}
    </Sheet>
  );
}
