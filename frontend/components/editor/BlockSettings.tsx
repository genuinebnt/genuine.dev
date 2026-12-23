"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { useEditorState } from "@tiptap/react";
import { useState, type CSSProperties } from "react";
import { soleImage } from "../../lib/editor/blocks";
import { cleanSetting, readSettings, settingsOf, TWO_WAYS, writeSetting, type Setting } from "../../lib/editor/blockSettings";
import { CALLOUT_VARIANTS } from "../../lib/editor/schema";
import { isRunnableLanguage } from "../../lib/runCode";
import { Segmented } from "../admin/settings/controls";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import { draftAlt, setImageWords } from "./aiTasks";
import { ChartNumbers } from "./ChartNumbers";
import { DraftField } from "./DraftField";
import { selectedBlock } from "./extensions/blockFocus";
import { CODE_LANGUAGES, TONE_COLOURS } from "./nodeViews";
import type { EditorSession } from "./useEditorSession";

export type SelectedBlock = { pos: number; index: number; count: number; node: Node };

/** The block the cursor is in, or the one selected whole. */
export function useSelectedBlock(editor: Editor | null): SelectedBlock | null {
  return useEditorState({
    editor,
    selector: ({ editor: e }): SelectedBlock | null => {
      const block = e && selectedBlock(e.state);
      return e && block ? { ...block, count: e.state.doc.childCount, node: e.state.doc.child(block.index) } : null;
    },
    // Nodes are persistent: an untouched block keeps its object, so identity is enough.
    equalityFn: (a, b) => a?.node === b?.node && a?.pos === b?.pos && a?.count === b?.count,
  });
}

/** Up to this many choices sit side by side in the panel; more go in a list. */
const SIDE_BY_SIDE = 3;

const settingsOfNode = (node: Node): Setting[] => (node.type.name === "directive" && node.attrs.name !== "codebase" ? settingsOf(String(node.attrs.name ?? ""), String(node.attrs.source ?? "")) : []);

/** Whether the block has anything to set besides its words. */
export const hasBlockSettings = (node: Node): boolean =>
  ["callout", "aside", "heading", "codeBlock", "image"].includes(node.type.name) || soleImage(node) !== null || settingsOfNode(node).length > 0;

/** What the block at `pos` can be set to: the same fields in the panel's Block tab and in a phone's sheet. */
export function BlockSettings({ session, pos, node }: { session: EditorSession; pos: number; node: Node }) {
  const { editor } = session;
  const [altBusy, setAltBusy] = useState(false);
  const attrs = node.attrs as Record<string, unknown>;
  const image = node.type.name === "image" ? node : soleImage(node);
  const imagePos = node.type.name === "image" ? pos : pos + 1;
  const source = String(attrs.source ?? "");

  const setAttrs = (next: Record<string, unknown>) =>
    editor?.commands.command(({ tr }) => {
      const target = tr.doc.nodeAt(pos);
      if (!target) return false;
      tr.setNodeMarkup(pos, undefined, { ...target.attrs, ...next });
      return true;
    });

  return (
    <>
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
                  onClick={() => setAttrs({ variant: tone })}
                >
                  {tone}
                </button>
              ))}
            </div>
          </div>
          <div className="k-fld">
            <label htmlFor="ins-title">Title</label>
            <input {...fieldProps("text")} id="ins-title" className="k-inp" value={String(attrs.title ?? "")} onChange={(event) => setAttrs({ title: event.target.value })} />
          </div>
        </>
      )}

      {node.type.name === "aside" && (
        <>
          <div className="k-fld">
            <label htmlFor="ins-avatar">Avatar</label>
            <input {...fieldProps("code")} id="ins-avatar" className="k-inp mono" maxLength={3} value={String(attrs.avatar ?? "")} onChange={(event) => setAttrs({ avatar: event.target.value })} />
          </div>
          <div className="k-fld">
            <label htmlFor="ins-who">Who</label>
            <input {...fieldProps("text")} id="ins-who" className="k-inp" value={String(attrs.title ?? "")} onChange={(event) => setAttrs({ title: event.target.value })} />
          </div>
        </>
      )}

      {node.type.name === "heading" && (
        <div className="k-fld">
          <span className="k-fld-l">Level</span>
          <div className="k-seg wide mono" role="group" aria-label="Level">
            {[1, 2, 3, 4].map((level) => (
              <button key={level} type="button" aria-pressed={attrs.level === level} className={attrs.level === level ? "on" : ""} onClick={() => setAttrs({ level })}>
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
            <input {...fieldProps("code")} id="ins-file" className="k-inp mono" placeholder="src/main.rs" value={String(attrs.filename ?? "")} onChange={(event) => setAttrs({ filename: event.target.value || null })} />
          </div>
          <div className="k-fld">
            <label htmlFor="ins-lang">Language</label>
            <Select
              id="ins-lang"
              mono
              value={String(attrs.language ?? "plaintext")}
              onChange={(language) => setAttrs({ language })}
              options={[...new Set([String(attrs.language ?? "plaintext"), ...CODE_LANGUAGES])].map((language) => ({ value: language, label: language }))}
            />
          </div>
          <div className="k-fld">
            <label htmlFor="ins-hl">Highlighted lines</label>
            <input {...fieldProps("code")} id="ins-hl" className="k-inp mono" placeholder="3-6, 9" value={String(attrs.highlight ?? "")} onChange={(event) => setAttrs({ highlight: event.target.value || null })} />
          </div>
          <div className="k-fld">
            <span className="k-fld-l">Behaviour</span>
            <Switch on={attrs.lineNumbers !== false} onChange={(on) => setAttrs({ lineNumbers: on })}>
              Line numbers
            </Switch>
            <Switch on={attrs.wrap === true} onChange={(on) => setAttrs({ wrap: on })}>
              Wrap long lines
            </Switch>
            {isRunnableLanguage(String(attrs.language ?? "")) && (
              <Switch on={attrs.runnable === true} onChange={(on) => setAttrs({ runnable: on })}>
              Readers can run it
            </Switch>
            )}
          </div>
        </>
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

      {settingsOfNode(node).map((setting) => (
        <DirectiveSetting key={setting.name} setting={setting} directive={String(attrs.name)} source={source} onChange={(next) => setAttrs({ source: next })} />
      ))}

      {node.type.name === "directive" && attrs.name === "chart" && <ChartNumbers source={source} onChange={(next) => setAttrs({ source: next })} />}
    </>
  );
}

/** One setting of a `:::` block, drawn by what it holds. */
function DirectiveSetting({ setting, directive, source, onChange }: { setting: Setting; directive: string; source: string; onChange: (source: string) => void }) {
  const { name, label, kind, required } = setting;
  const value = readSettings(directive, source)[name];
  const write = (next: string | true | null) => onChange(writeSetting(directive, source, name, next));
  const id = `ins-set-${name}`;

  const ways = TWO_WAYS[name];
  if (ways) {
    const options = [{ value: "on", label: ways.on }, { value: "off", label: ways.off }];
    return (
      <div className="k-fld">
        <span className="k-fld-l">{label}</span>
        <Segmented label={label} value={value === true ? "on" : "off"} options={options} onChange={(way) => write(way === "on" || null)} />
      </div>
    );
  }
  if (typeof kind === "object" && "flag" in kind) {
    return (
      <Switch on={value === true} onChange={(on) => write(on || null)}>
        {label}
      </Switch>
    );
  }
  if (typeof kind === "object") {
    const options = [...kind.choice.map((choice) => ({ value: choice, label: choice[0].toUpperCase() + choice.slice(1) })), ...(required ? [] : [{ value: "", label: "Not said" }])];
    const chosen = typeof value === "string" ? value : "";
    const choose = (next: string) => write(next || null);
    return (
      <div className="k-fld">
        <span className="k-fld-l">{label}</span>
        {options.length <= SIDE_BY_SIDE ? <Segmented label={label} mono value={chosen} options={options} onChange={choose} /> : <Select ariaLabel={label} mono value={chosen} options={options} onChange={choose} />}
      </div>
    );
  }
  const code = kind === "word" || kind === "number";
  return (
    <div className="k-fld">
      <label htmlFor={id}>{label}</label>
      <DraftField kind={kind === "number" ? "number" : code ? "code" : "text"} id={id} className={`k-inp${code ? " mono" : ""}`} value={typeof value === "string" ? value : ""} clean={(typed) => cleanSetting(setting, typed)} onWrite={write} />
    </div>
  );
}
