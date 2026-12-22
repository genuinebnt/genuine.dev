"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { onItsOwnLine, writtenFormula } from "../../lib/editor/formulas";
import { fieldProps } from "../../lib/fieldKinds";
import { drawFormula, formulaProblem } from "../../lib/katex";
import { openFormula, type OpenFormula } from "./extensions/formulas";
import { Popover } from "./Popover";

/** The box of the selected formula: its TeX, how it will look and what is wrong with it (drawing: "Maths in a sentence"). */
export function FormulaBox({ editor }: { editor: Editor }) {
  const formula = useEditorState({ editor, selector: ({ editor: e }) => openFormula(e.state) });
  if (!formula) return null;
  return <OpenBox key={`${formula.from} ${formula.tex}`} editor={editor} formula={formula} />;
}

const anchor = () => document.querySelector(".ed-ws .ed-tex.on")?.getBoundingClientRect() ?? null;

function OpenBox({ editor, formula }: { editor: Editor; formula: OpenFormula }) {
  const [tex, setTex] = useState(formula.tex);
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const written = tex.trim() === "" ? "" : writtenFormula(tex, formula.display);

  useEffect(() => {
    if (formula.editing) field.current?.focus();
  }, [formula.editing]);

  useEffect(() => {
    let current = true;
    if (preview.current) drawFormula(preview.current, tex, formula.display);
    void formulaProblem(tex).then(
      (found) => current && setProblem(found),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [tex, formula.display]);

  /** Writes what the field holds, unless no formula can hold it; an emptied field takes the formula out. */
  const save = () => {
    if (written === null || tex === formula.tex) return;
    editor
      .chain()
      .command(({ tr }) => {
        tr.insertText(written, formula.from, formula.to);
        return true;
      })
      .run();
  };
  /** Back to the text, right after the formula. */
  const leave = () => {
    const after = tex === formula.tex || written === null ? formula.to : formula.from + written.length;
    save();
    editor
      .chain()
      .command(({ tr }) => {
        tr.setSelection(TextSelection.create(tr.doc, after));
        return true;
      })
      .focus()
      .run();
  };

  const canStandAlone = tex.trim() !== "" && onItsOwnLine(editor.state.tr, formula) !== null;
  const standAlone = () => editor.chain().focus().command(({ tr }) => onItsOwnLine(tr, { ...formula, tex }) !== null).run();

  return (
    <Popover anchor={anchor} onClose={save} className="ed-texbox">
      <input
        {...fieldProps("code")}
        ref={field}
        className="k-inp"
        aria-label="Formula, in TeX"
        value={tex}
        onChange={(event) => setTex(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          if (event.key === "Enter" && written === null) return;
          leave();
        }}
      />
      <div className="ed-texbox-look" ref={preview} />
      <div className="ed-texbox-foot">
        <span role="status" className={written === null || problem ? "bad" : undefined}>
          {written === null ? "A formula can’t hold a backtick or end in a backslash" : (problem ?? "Type $…$ to start one")}
        </span>
        {canStandAlone && (
          <button type="button" className="k-btn ghost" onClick={standAlone}>
            Own line
          </button>
        )}
        <button type="button" className="k-btn go" disabled={written === null} onClick={leave}>
          Done
        </button>
      </div>
    </Popover>
  );
}
