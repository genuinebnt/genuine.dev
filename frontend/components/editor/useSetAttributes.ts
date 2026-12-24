import type { NodeViewProps } from "@tiptap/react";
import { useCallback } from "react";
import { runAction } from "../../lib/actions/registry";

/** Changes the settings of the block a node view draws, through the same action its panel goes by. */
export function useSetAttributes(getPos: NodeViewProps["getPos"]) {
  return useCallback(
    (attributes: Record<string, unknown>) => {
      const pos = getPos();
      if (pos !== undefined) runAction("editor.setBlock", { pos, attributes });
    },
    [getPos],
  );
}
