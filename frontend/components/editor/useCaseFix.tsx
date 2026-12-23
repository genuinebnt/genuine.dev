"use client";

import { useEditorState, type NodeViewProps } from "@tiptap/react";
import { useSyncExternalStore } from "react";
import { withChange } from "../../lib/editor/askCode";
import { ProposedCode } from "./drawing/ProposedCode";
import { caseTrials } from "./extensions/caseTrials";

const nothing = () => () => {};

/** The change found for the cases that broke this code block, drawn in place of its code: the lines that go and the ones that come. */
export function useCaseFix({ node, editor, getPos }: Pick<NodeViewProps, "node" | "editor" | "getPos">) {
  const trial = useEditorState({ editor, selector: ({ editor: e }) => caseTrials(e.state).find(({ pos, isOpen }) => isOpen && pos === getPos())?.trial ?? null });
  const state = useSyncExternalStore(trial?.subscribe ?? nothing, () => trial?.now() ?? null, () => null);
  if (state?.fix?.step !== "ready" || state.code !== node.textContent) return null;
  return <ProposedCode block={withChange(node, state.fix.code)} language={String(node.attrs.language ?? "")} />;
}
