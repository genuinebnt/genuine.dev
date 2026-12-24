"use client";

import { useCallback, type ReactNode } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Rendered } from "../Rendered";
import { useSetAttributes } from "../useSetAttributes";
import { CodebaseForm } from "./CodebaseForm";
import { useCodebase } from "./useCodebase";

/**
 * A `:::codebase` block in the editor. Unselected it is the block as readers see it, its buttons (Back, Next,
 * Play, files, tabs) working in place; clicking anything else selects it, and selected it is the form (title,
 * files, code, steps). A block the form cannot represent without losing something is left to
 * the source editor, with the reasons, so opening it can never change it.
 */
export function CodebaseBlock(props: NodeViewProps & { fallback: (notice: ReactNode) => ReactNode }) {
  const { node, selected, getPos, fallback } = props;
  const setAttributes = useSetAttributes(getPos);
  const source = String(node.attrs.source ?? "");
  const commit = useCallback((next: string) => setAttributes({ source: next }), [setAttributes]);
  const codebase = useCodebase(source, commit);

  if (!codebase.loaded || codebase.loaded.problems.length > 0) {
    const problems = codebase.loaded?.problems ?? ["This text is not a code project."];
    return fallback(
      <div className="cpe-notice" role="note">
        <b>The form can&apos;t open this block without changing it.</b>
        <ul>
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
        <span>Edit the source to fix it.</span>
      </div>,
    );
  }

  if (!selected) {
    return (
      <NodeViewWrapper className="nv-dir" data-drag-handle="">
        <div contentEditable={false}>
          <Rendered markdown={source} interactive />
        </div>
      </NodeViewWrapper>
    );
  }
  return <CodebaseForm {...props} codebase={{ project: codebase.loaded.project, run: codebase.run }} />;
}
