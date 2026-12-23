import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { formulasIn, type Formula } from "../../../lib/editor/formulas";
import { drawFormula } from "../../../lib/katex";

/** The selected formula, and whether its box should take the cursor. */
export type OpenFormula = Formula & { editing: boolean };

type FormulasState = { formulas: Formula[]; editing: boolean };

const key = new PluginKey<FormulasState>("formulas");

/** The formula that is selected as a whole, which is the one its box is about. */
export function openFormula(state: EditorState): OpenFormula | null {
  const held = key.getState(state);
  const { from, to } = state.selection;
  const formula = held?.formulas.find((each) => each.from === from && each.to === to);
  return formula ? { ...formula, editing: held!.editing } : null;
}

const isInside = (formula: Formula, pos: number) => pos > formula.from && pos < formula.to;

function select(view: EditorView, formula: Formula, editing: boolean): void {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, formula.from, formula.to)).setMeta(key, editing).scrollIntoView());
}

function drawn(formula: Formula, open: boolean): (view: EditorView, getPos: () => number | undefined) => HTMLElement {
  return (view, getPos) => {
    const dom = document.createElement("span");
    dom.className = open ? "ed-tex on" : "ed-tex";
    dom.addEventListener("click", () => {
      const end = getPos();
      const pressed = key.getState(view.state)?.formulas.find((each) => each.to === end);
      if (pressed) select(view, pressed, true);
    });
    drawFormula(dom, formula.tex, formula.display);
    return dom;
  };
}

/**
 * Draws `$…$` in a sentence as the page will, over the text it is written as. To the keys a drawn formula is one thing: an
 * arrow or Backspace beside it selects it whole, Shift and an arrow reach over it, Enter opens its box (`FormulaBox`). While the cursor is inside one, which
 * typing its first dollar last does, the text shows instead.
 */
export const Formulas = Extension.create({
  name: "formulas",
  // Its keys come before those that act on blocks, as a selected formula's Enter and Escape are not about the block.
  priority: 900,

  addProseMirrorPlugins() {
    return [
      new Plugin<FormulasState>({
        key,
        state: {
          init: (_, state) => ({ formulas: formulasIn(state.doc), editing: false }),
          apply(tr, held) {
            const editing = (tr.getMeta(key) as boolean | undefined) ?? (held.editing && !tr.docChanged && !tr.selectionSet);
            return tr.docChanged ? { formulas: formulasIn(tr.doc), editing } : editing === held.editing ? held : { ...held, editing };
          },
        },
        props: {
          decorations(state) {
            const { formulas } = key.getState(state)!;
            if (formulas.length === 0) return null;
            const { from, to } = state.selection;
            return DecorationSet.create(
              state.doc,
              formulas.flatMap((formula) => {
                if (isInside(formula, from) || isInside(formula, to)) return [Decoration.inline(formula.from, formula.to, { class: "ed-tex-src" })];
                const open = formula.from === from && formula.to === to;
                return [
                  Decoration.inline(formula.from, formula.to, { class: "ed-tex-under" }),
                  // After the text and before the cursor, so the cursor beside a formula never stands in the text it hides.
                  Decoration.widget(formula.to, drawn(formula, open), { side: -1, key: `${open ? "on " : ""}${formula.display ? "$$" : "$"}${formula.tex}` }),
                ];
              }),
            );
          },
          handleKeyDown(view, event) {
            if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return false;
            const { state } = view;
            const { formulas } = key.getState(state)!;
            const goTo = (head: number, anchor = head) => {
              view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, anchor, head)).scrollIntoView());
              return true;
            };
            if (event.shiftKey) {
              const { selection } = state;
              if (!(selection instanceof TextSelection) || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return false;
              const crossed = formulas.find((formula) => (event.key === "ArrowLeft" ? formula.to : formula.from) === selection.head);
              return crossed ? goTo(event.key === "ArrowLeft" ? crossed.from : crossed.to, selection.anchor) : false;
            }
            const open = openFormula(state);
            if (open) {
              if (event.key === "Enter") {
                select(view, open, true);
                return true;
              }
              if (event.key === "ArrowLeft") return goTo(open.from);
              if (event.key === "ArrowRight" || event.key === "Escape") return goTo(open.to);
              return false;
            }
            if (!state.selection.empty) return false;
            const back = event.key === "ArrowLeft" || event.key === "Backspace";
            if (!back && event.key !== "ArrowRight" && event.key !== "Delete") return false;
            const beside = formulas.find((formula) => (back ? formula.to : formula.from) === state.selection.from);
            if (!beside) return false;
            select(view, beside, false);
            return true;
          },
        },
      }),
    ];
  },
});
