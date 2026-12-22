"use client";

import { fieldProps } from "@/lib/fieldKinds";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { useRef, useState } from "react";
import { blockAiActions, blockInstruction, explainQuestion, type BlockAiAction } from "../../lib/editor/blockMenu";
import { askAboutSelection } from "./askAbout";
import { fixDirectiveArguments } from "./blockAssist";
import { moveInMenu } from "./menuKeys";
import type { EditorSession } from "./useEditorSession";

/**
 * The block's own AI menu in the Block tab (board A5, N14): what the registry says this directive can have done to it, on the
 * block itself and not only on a text selection. Every rewrite comes back as a diff against the block, checked by the linter
 * before it shows; Explain opens the assistant panel with the block attached.
 */
export function BlockAiMenu({ session, pos, node }: { session: EditorSession; pos: number; node: ProseNode }) {
  const name = String(node.attrs.name ?? "");
  const actions = blockAiActions(name);
  const [asking, setAsking] = useState<BlockAiAction | null>(null);
  const [line, setLine] = useState("");
  // The row that opened the question, which has the focus again when the question is dropped.
  const askedFrom = useRef<HTMLElement | null>(null);
  if (actions.length === 0) return null;
  const range = { from: pos, to: pos + node.nodeSize };

  const rewrite = (action: BlockAiAction, said: string) => {
    void session.composer.run(blockInstruction(name, action, said), { mode: "replace", ...range }, { keepsWords: true });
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
      case "turn_into":
        // The conversions are the field below: Exact ones need no wait, the rest ask the assistant.
        setAsking(null);
        document.getElementById("block-turn-into")?.scrollIntoView({ block: "nearest" });
        return;
      case "fix_args":
        fixDirectiveArguments(session, pos);
        return;
      case "explain":
        askAboutSelection(session, "directive", range, explainQuestion(name));
        return;
    }
  };

  /** Turn into and Fix arguments are done by rule; the rest are the assistant's. */
  const needsModel = (action: BlockAiAction) => !session.aiModel && action.id !== "turn_into" && action.id !== "fix_args";
  const cannotAsk = asking?.id === "add_part" && !line.trim();

  return (
    <div className="k-fld" data-tile="block-ai-menu">
      <span className="k-fld-l">✦ AI on this block</span>
      <div className="ab-list" role="menu" aria-label={`Assistant actions for the ${name} block`} onKeyDown={moveInMenu}>
        {actions.map((action) => (
          <div key={action.label}>
            <button type="button" role="menuitem" className="ab-btn sm ghost" style={{ width: "100%", justifyContent: "flex-start" }} disabled={needsModel(action)} data-tip={needsModel(action) ? (session.aiReason ?? undefined) : undefined} onClick={(event) => {
              askedFrom.current = event.currentTarget;
              choose(action);
            }}>
              ✦ {action.label}
            </button>
          </div>
        ))}
      </div>
      {asking && (
        <div className="ab-row" style={{ marginTop: 6 }}>
          <input
            className="k-inp"
            style={{ flex: 1, minWidth: 0 }}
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
          <button type="button" className="ab-btn pri sm" disabled={cannotAsk} onClick={() => rewrite(asking, line)}>
            Ask
          </button>
        </div>
      )}
      <span className="k-help">Every result is a diff, linted before it shows.</span>
    </div>
  );
}
