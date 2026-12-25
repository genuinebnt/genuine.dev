"use client";

import { fieldProps } from "@/lib/fieldKinds";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { useRef, useState } from "react";
import { blockAiActions, blockAnswerProblem, blockInstruction, explainQuestion, type BlockAiAction } from "../../lib/editor/blockMenu";
import { askAboutSelection } from "./askAbout";
import { fixDirectiveArguments } from "./blockAssist";
import LineIcon from "../ui/LineIcon";
import { moveInMenu } from "../ui/menuFocus";
import type { EditorSession } from "./useEditorSession";

/**
 * The block's own AI menu in the Block tab (board A5, N14): what the registry says this directive can have done to it, on the
 * block itself and not only on a text selection. Every rewrite comes back as a diff against the block, checked by the linter
 * before it shows; Explain opens the assistant panel with the block attached.
 */
export function BlockAiMenu({ session, pos, node }: { session: EditorSession; pos: number; node: ProseNode }) {
  const name = String(node.attrs.name ?? "");
  // What it can turn into is the tab's own list.
  const actions = blockAiActions(name).filter((action) => action.id !== "turn_into");
  const [asking, setAsking] = useState<BlockAiAction | null>(null);
  const [line, setLine] = useState("");
  // The row that opened the question, which has the focus again when the question is dropped.
  const askedFrom = useRef<HTMLElement | null>(null);
  if (actions.length === 0) return null;
  const range = { from: pos, to: pos + node.nodeSize };

  const rewrite = (action: BlockAiAction, said: string) => {
    void session.composer.run(blockInstruction(name, action, said), { mode: "replace", ...range }, { keepsWords: true, keptTo: (original, answer) => blockAnswerProblem(action, original, answer) });
    setAsking(null);
    setLine("");
  };
  const choose = (action: BlockAiAction) => {
    switch (action.id) {
      case "improve_inside":
        rewrite(action, "");
        return;
      case "add_part":
      case "reorder_parts":
        setAsking(asking?.label === action.label ? null : action);
        return;
      case "fix_args":
        fixDirectiveArguments(session, pos);
        return;
      case "explain":
        askAboutSelection(session, "directive", range, explainQuestion(name));
        return;
    }
  };

  /** Fix arguments is done by rule; the rest are the assistant's. */
  const needsModel = (action: BlockAiAction) => !session.aiModel && action.id !== "fix_args";
  const cannotAsk = asking?.id === "add_part" && !line.trim();

  return (
    <div className="k-fld" data-tile="block-ai-menu">
      <span className="k-fld-l">Ask the assistant</span>
      <div className="ed-rows" role="menu" aria-label={`Assistant actions for the ${name} block`} onKeyDown={moveInMenu}>
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            role="menuitem"
            className={`mi${needsModel(action) ? " dis" : ""}`}
            aria-expanded={action.asks ? asking?.label === action.label : undefined}
            disabled={needsModel(action)}
            data-tip={needsModel(action) ? (session.aiReason ?? undefined) : undefined}
            onClick={(event) => {
              askedFrom.current = event.currentTarget;
              choose(action);
            }}
          >
            <i>
              <LineIcon name="star" />
            </i>
            <span>{action.label}</span>
          </button>
        ))}
      </div>
      {asking && (
        <div className="ed-ins-ask">
          <input
            className="k-inp"
            autoFocus
            aria-label={asking.label}
            placeholder={asking.asks ?? ""}
            value={line}
            onChange={(event) => setLine(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && !cannotAsk) rewrite(asking, line);
              else if (event.key === "Escape") {
                setAsking(null);
                askedFrom.current?.focus();
              }
            }}
            {...fieldProps("text")}
          />
          <button type="button" className="k-btn xs go" disabled={cannotAsk} onClick={() => rewrite(asking, line)}>
            Ask
          </button>
        </div>
      )}
      <span className="k-help">You see every change before it is made.</span>
    </div>
  );
}
