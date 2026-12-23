import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { CaseTrial, type CaseRequests } from "../../../lib/editor/caseTrial";

/** A trial, the code block it is about and the box its card is drawn into, right under that block. A closed one keeps its results. */
export type OpenTrial = { pos: number; trial: CaseTrial; isOpen: boolean; slot: HTMLElement; key: string };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    caseTrials: {
      /** Tries the cases the code block at `pos` may not handle; results that are still about its code are shown again instead. */
      tryCases: (pos: number, requests: CaseRequests) => ReturnType;
      closeCases: (trial: CaseTrial) => ReturnType;
    };
  }
}

const key = new PluginKey<OpenTrial[]>("caseTrials");
let nextId = 0;

export const caseTrials = (state: EditorState): OpenTrial[] => key.getState(state) ?? [];

/** What of the post's other code goes along, for the types the block uses: the nearest blocks in its language, up to this many characters. */
const ELSEWHERE_LIMIT = 6000;

function codeElsewhere({ doc }: EditorState, pos: number, language: string): string {
  const others: { at: number; code: string }[] = [];
  doc.descendants((node, at) => {
    if (node.type.name === "codeBlock" && at !== pos && node.attrs.language === language) others.push({ at, code: node.textContent });
    return node.type.name !== "codeBlock";
  });
  others.sort((a, b) => Math.abs(a.at - pos) - Math.abs(b.at - pos));
  let left = ELSEWHERE_LIMIT;
  return others.filter(({ code }) => (left -= code.length + 2) >= 0).map(({ code }) => code).join("\n\n");
}

function newSlot(): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "ag-slot";
  slot.contentEditable = "false";
  return slot;
}

/** Which code blocks have cases tried on them: in the editor's state, so that a trial follows its block through every edit. */
export const CaseTrials = Extension.create({
  name: "caseTrials",

  addCommands() {
    return {
      tryCases:
        (pos, requests) =>
        ({ tr, state, editor, dispatch }) => {
          const node = tr.doc.nodeAt(pos);
          if (node?.type.name !== "codeBlock") return false;
          if (!dispatch) return true;
          const code = node.textContent;
          const known = caseTrials(state).find((one) => one.pos === pos);
          const kept = known && known.trial.now().code === code && known.trial.now().step !== "failed" ? known : null;
          if (kept) {
            tr.setMeta(key, { ...kept, isOpen: true });
            return true;
          }
          known?.trial.stop();
          const language = String(node.attrs.language ?? "");
          const elsewhere = editor.storage.bridge.assist.hidesSection ? "" : codeElsewhere(state, pos, language);
          const trial = new CaseTrial({ language, code, elsewhere }, requests);
          tr.setMeta(key, { pos, trial, isOpen: true, slot: newSlot(), key: `cases-${(nextId += 1)}` });
          void trial.start();
          return true;
        },
      closeCases:
        (trial) =>
        ({ tr, state, dispatch }) => {
          const known = caseTrials(state).find((one) => one.trial === trial);
          if (known && dispatch) tr.setMeta(key, { ...known, isOpen: false });
          return known !== undefined;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<OpenTrial[]>({
        key,
        state: {
          init: () => [],
          apply(tr, open) {
            const moved = tr.docChanged
              ? open.flatMap((one) => {
                  const { pos, deleted } = tr.mapping.mapResult(one.pos);
                  return !deleted && tr.doc.nodeAt(pos)?.type.name === "codeBlock" ? [{ ...one, pos }] : [];
                })
              : open;
            const changed = tr.getMeta(key) as OpenTrial | undefined;
            return changed ? [...moved.filter((one) => one.pos !== changed.pos), changed] : moved;
          },
        },
        props: {
          decorations: (state) =>
            DecorationSet.create(
              state.doc,
              caseTrials(state).flatMap(({ pos, isOpen, slot, key: name }) => {
                const node = isOpen ? state.doc.nodeAt(pos) : null;
                return node ? [Decoration.widget(pos + node.nodeSize, () => slot, { side: -1, key: name, stopEvent: () => true, ignoreSelection: true })] : [];
              }),
            ),
        },
      }),
    ];
  },
});
