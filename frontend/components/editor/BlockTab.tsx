"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";
import { captionOf, describeBlock, soleImage } from "../../lib/editor/blocks";
import { CALLOUT_VARIANTS, type CalloutVariant } from "../../lib/editor/schema";
import { blockRunOf, blocksLabel, countOf } from "../../lib/editor/blockRange";
import { cellAt, columnsOf, stepTable, type Axis, type TableStep } from "../../lib/editor/tableShape";
import { selectedBlock } from "./extensions/blockFocus";
import { isRunnableLanguage } from "../../lib/runCode";
import { CODE_LANGUAGES, TONE_COLOURS } from "./nodeViews";
import { CodebaseInspector } from "./codebase/CodebaseInspector";
import { BlockAiMenu } from "./BlockAiMenu";
import { ConvertField } from "./ConvertField";
import { draftAlt, setImageWords } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";
import { Select } from "@/components/ui/Select";
import { KeyHint } from "../KeyHint";
import { runAction } from "../../lib/actions/registry";
import type { TurnTarget } from "../../lib/editor/turnTargets";
import { turnBlock } from "./turnBlock";

type Selected = { pos: number; index: number; count: number; node: Node };

/** The colour of a block's badge: what the outline and the board use for each kind. */
function badgeColour(node: Node): string {
  switch (node.type.name) {
    case "callout":
      return TONE_COLOURS[(node.attrs.variant as CalloutVariant | null) ?? "note"] ?? "var(--dim)";
    case "aside":
      return "var(--vio)";
    case "codeBlock":
      return "var(--fnc)";
    case "heading":
      return "var(--acc)";
    default:
      return soleImage(node) ? "var(--grn)" : "var(--mut)";
  }
}

const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className="k-switch" onClick={() => onChange(!on)}>
    <span className="k-track" />
    {label}
  </button>
);

/**
 * The Block tab: what the selected block is, its settings, what it can turn into, and the
 * keys that move it (Editor board, right panel "Block").
 */
export function BlockTab({ session }: { session: EditorSession }) {
  const { editor, renderer } = session;
  const selected = useEditorState({
    editor,
    selector: ({ editor: e }): Selected | null => {
      if (!e) return null;
      const block = selectedBlock(e.state);
      if (!block) return null;
      return { ...block, count: e.state.doc.childCount, node: e.state.doc.child(block.index) };
    },
    // Nodes are persistent: an untouched block keeps its object, so identity is enough.
    equalityFn: (a, b) => a?.node === b?.node && a?.pos === b?.pos && a?.count === b?.count,
  });
  const together = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const run = e && blockRunOf(e.state.selection);
      return run ? countOf(run) : 0;
    },
  });
  const [altBusy, setAltBusy] = useState(false);

  if (!editor || !selected) {
    return <p className="cap">Put the cursor in a block to see its settings.</p>;
  }
  if (together !== null && together > 1) {
    return <p className="cap">{blocksLabel(together)} selected. Click one to see its settings.</p>;
  }
  const { node, pos } = selected;
  const description = describeBlock(node);
  const attrs = node.attrs as Record<string, unknown>;

  const setAttrs = (at: number, next: Record<string, unknown>) =>
    editor
      .chain()
      .command(({ tr }) => {
        const target = tr.doc.nodeAt(at);
        if (!target) return false;
        tr.setNodeMarkup(at, undefined, { ...target.attrs, ...next });
        return true;
      })
      .run();

  const turnInto = (target: TurnTarget) => turnBlock(editor, renderer, pos, target);

  /** A keycap where there is a keyboard, a glyph where there is only a finger. */
  const blockKey = (label: string, key: string, glyph: string, run: () => void, disabled = false) => (
    <button type="button" className="k-btn xs ghost" aria-label={label} disabled={disabled} onClick={run}>
      <KeyHint>{key}</KeyHint>
      <span className="tap" aria-hidden="true">{glyph}</span>
    </button>
  );

  /** On the cursor's row or column, or on the last one when the table is selected whole. */
  const stepAtCaret = (axis: Axis, step: TableStep) => {
    const at = cellAt(editor.state.selection.$from) ?? { table: pos, row: node.childCount - 1, column: columnsOf(node) - 1 };
    const tr = stepTable(editor.state, at, axis, step);
    if (tr) editor.view.dispatch(tr);
    editor.view.focus();
  };

  const image = node.type.name === "image" ? node : soleImage(node);
  const imagePos = node.type.name === "image" ? pos : pos + 1;

  return (
    <div className="ed-ins">
      <div className="ed-ins-head">
        <span className="ic mono" style={{ "--c": badgeColour(node) } as CSSProperties}>
          {description.code}
        </span>
        <div>
          <b>{description.name}</b>
          <div className="cap">
            block {selected.index + 1} of {selected.count}
          </div>
        </div>
      </div>

      {node.type.name === "callout" && (
        <>
          <div className="k-fld">
            <span className="k-fld-l">Tone</span>
            <div className="k-seg mono tones">
              {CALLOUT_VARIANTS.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  aria-pressed={(attrs.variant ?? "note") === tone}
                  className={(attrs.variant ?? "note") === tone ? "on" : ""}
                  style={{ "--c": TONE_COLOURS[tone] } as CSSProperties}
                  onClick={() => setAttrs(pos, { variant: tone })}
                >
                  {tone}
                </button>
              ))}
            </div>
          </div>
          <div className="k-fld">
            <label htmlFor="ins-title">Title</label>
            <input {...fieldProps("text")} id="ins-title" className="k-inp" value={String(attrs.title ?? "")} onChange={(event) => setAttrs(pos, { title: event.target.value })} />
          </div>
        </>
      )}

      {node.type.name === "aside" && (
        <>
          <div className="k-fld">
            <label htmlFor="ins-avatar">Avatar</label>
            <input {...fieldProps("code")} id="ins-avatar" className="k-inp mono" maxLength={3} value={String(attrs.avatar ?? "")} onChange={(event) => setAttrs(pos, { avatar: event.target.value })} />
          </div>
          <div className="k-fld">
            <label htmlFor="ins-who">Who</label>
            <input {...fieldProps("text")} id="ins-who" className="k-inp" value={String(attrs.title ?? "")} onChange={(event) => setAttrs(pos, { title: event.target.value })} />
          </div>
        </>
      )}

      {(node.type.name === "callout" || node.type.name === "aside" || node.type.name === "blockquote") && (
        <div className="k-fld">
          <span className="k-fld-l">Turn into</span>
          <div className="chips">
            {node.type.name !== "aside" && (
              <button className="k-chip sm" type="button" onClick={() => turnInto("aside")}>
                Aside
              </button>
            )}
            {node.type.name !== "blockquote" && (
              <button className="k-chip sm" type="button" onClick={() => turnInto("quote")}>
                Quote
              </button>
            )}
            <button className="k-chip sm" type="button" onClick={() => turnInto("details")}>
              Toggle
            </button>
            <button className="k-chip sm" type="button" onClick={() => turnInto("paragraph")}>
              Paragraph
            </button>
          </div>
        </div>
      )}

      {["bulletList", "orderedList", "directive", "rawBlock", "paragraph", "codeBlock"].includes(node.type.name) && !soleImage(node) && (
        <div id="block-turn-into">
          <ConvertField session={session} pos={pos} node={node} />
        </div>
      )}

      {node.type.name === "heading" && (
        <div className="k-fld">
          <span className="k-fld-l">Level</span>
          <div className="k-seg mono" style={{ width: "100%" }} role="group" aria-label="Level">
            {[1, 2, 3, 4].map((level) => (
              <button key={level} type="button" aria-pressed={attrs.level === level} className={attrs.level === level ? "on" : ""} onClick={() => setAttrs(pos, { level })}>
                H{level}
              </button>
            ))}
          </div>
        </div>
      )}

      {node.type.name === "codeBlock" && (
        <>
          <div className="k-fld">
            <label htmlFor="ins-file">File name</label>
            <input {...fieldProps("code")} id="ins-file" className="k-inp mono" placeholder="src/main.rs" value={String(attrs.filename ?? "")} onChange={(event) => setAttrs(pos, { filename: event.target.value || null })} />
          </div>
          <div className="k-fld">
            <label htmlFor="ins-lang">Language</label>
            <Select
              id="ins-lang"
              mono
              value={String(attrs.language ?? "plaintext")}
              onChange={(language) => setAttrs(pos, { language })}
              options={[...new Set([String(attrs.language ?? "plaintext"), ...CODE_LANGUAGES])].map((language) => ({ value: language, label: language }))}
            />
          </div>
          <div className="k-fld">
            <label htmlFor="ins-hl">Highlighted lines</label>
            <input {...fieldProps("code")} id="ins-hl" className="k-inp mono" placeholder="3-6, 9" value={String(attrs.highlight ?? "")} onChange={(event) => setAttrs(pos, { highlight: event.target.value || null })} />
          </div>
          <div className="k-fld">
            <span className="k-fld-l">Behaviour</span>
            <Switch on={attrs.lineNumbers !== false} label="Line numbers" onChange={(on) => setAttrs(pos, { lineNumbers: on })} />
            <Switch on={attrs.wrap === true} label="Wrap long lines" onChange={(on) => setAttrs(pos, { wrap: on })} />
            {isRunnableLanguage(String(attrs.language ?? "")) && (
              <Switch on={attrs.runnable === true} label="Readers can run it" onChange={(on) => setAttrs(pos, { runnable: on })} />
            )}
          </div>
        </>
      )}

      {node.type.name === "table" && (
        <div className="k-fld">
          <span className="k-fld-l">Rows and columns · {description.detail}</span>
          <div className="chips">
            <button className="k-chip sm" type="button" onClick={() => stepAtCaret("row", "after")}>
              + row
            </button>
            <button className="k-chip sm" type="button" onClick={() => stepAtCaret("column", "after")}>
              + column
            </button>
            <button className="k-chip sm" type="button" onClick={() => stepAtCaret("row", "delete")}>
              − row
            </button>
            <button className="k-chip sm" type="button" onClick={() => stepAtCaret("column", "delete")}>
              − column
            </button>
          </div>
        </div>
      )}

      {image && (
        <div className="k-fld">
          <label htmlFor="ins-alt" className="ed-fldlab">
            Alt text
            <button
              type="button"
              className="ai"
              disabled={altBusy}
              onClick={() => {
                setAltBusy(true);
                draftAlt(session, imagePos)
                  .then((alt) => alt && setImageWords(session, imagePos, { alt }))
                  .catch(session.aiFailed)
                  .finally(() => setAltBusy(false));
              }}
            >
              {altBusy ? "✦ writing…" : "✦ write"}
            </button>
          </label>
          <textarea {...areaProps("text")} id="ins-alt" className="k-inp" value={String(image.attrs.alt ?? "")} onChange={(event) => setImageWords(session, imagePos, { alt: event.target.value })} />
          <span className={`k-help${image.attrs.alt ? "" : " err"}`}>{image.attrs.alt ? "Read aloud in place of the image" : "Screen readers skip an image with no alt text"}</span>
        </div>
      )}

      {image && (
        <div className="k-fld">
          <label htmlFor="ins-cap">Caption</label>
          <textarea {...areaProps("text")} id="ins-cap" className="k-inp" value={String(image.attrs.title ?? "")} onChange={(event) => setImageWords(session, imagePos, { title: captionOf(event.target.value) })} />
          <span className="k-help">Shown under the image</span>
        </div>
      )}

      {node.type.name === "directive" && <BlockAiMenu session={session} pos={pos} node={node} />}

      {node.type.name === "directive" && attrs.name === "codebase" && (
        <CodebaseInspector source={String(attrs.source ?? "")} commit={(source) => setAttrs(pos, { source })} />
      )}

      {node.type.name === "directive" && (
        <div className="k-fld">
          <label htmlFor="ins-src">Source</label>
          <textarea {...areaProps("code")} id="ins-src" className="k-inp mono" rows={8} value={String(attrs.source ?? "")} onChange={(event) => setAttrs(pos, { source: event.target.value })} />
          <span className="k-help">The site renders this block from its source.</span>
        </div>
      )}

      <div className="ly-kv ed-blockacts" style={{ fontSize: 12.5 }}>
        <div>
          <span>Duplicate</span>
          <b>{blockKey("Duplicate the block", "⌘D", "⧉", () => void runAction("editor.duplicateBlock"))}</b>
        </div>
        <div>
          <span>Move</span>
          <b>
            {blockKey("Move the block up", "⌥↑", "↑", () => void runAction("editor.moveBlock", { direction: "up" }), selected.index === 0)}
            {blockKey("Move the block down", "⌥↓", "↓", () => void runAction("editor.moveBlock", { direction: "down" }), selected.index === selected.count - 1)}
          </b>
        </div>
        <div>
          <span>Delete</span>
          <b>{blockKey("Delete the block", "⌫", "Delete", () => void runAction("editor.deleteBlock"))}</b>
        </div>
      </div>
    </div>
  );
}
