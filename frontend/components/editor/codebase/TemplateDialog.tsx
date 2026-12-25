"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useState } from "react";
import { runAction } from "../../../lib/actions/registry";
import { toWire } from "../../../lib/codeProject/codec";
import { startProject, TEMPLATES } from "../../../lib/codeProject/templates";
import { Dialog } from "../Dialogs";
import type { EditorSession } from "../useEditorSession";
import ErrorNote from "../../ui/ErrorNote";

/**
 * "New code project" (board "Start from a template"): six starting points that need only the standard
 * library, then the block opens in the editor with its entry already marked. A blank one asks for its
 * first file's name.
 */
export function CodebaseTemplateDialog({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const { editor, renderer } = session;
  const [picked, setPicked] = useState(TEMPLATES[0].id);
  const [title, setTitle] = useState("");
  const [firstFile, setFirstFile] = useState("main.txt");
  const [error, setError] = useState<string | null>(null);
  const template = TEMPLATES.find((t) => t.id === picked) ?? TEMPLATES[0];

  const insert = () => {
    if (!editor) return;
    const made = startProject(template, title, firstFile);
    if (!made.ok) {
      setError(made.message);
      return;
    }
    try {
      const markdown = renderer.writeCodebase(toWire(made.project));
      runAction("editor.putIn", { markdown });
      onClose();
    } catch {
      setError("The project could not be written. Try another template.");
    }
  };

  return (
    <Dialog
      title="New code project"
      onClose={onClose}
      aside={<kbd className="cpe-esc">Esc</kbd>}
      footer={
        <>
          <button type="button" className="k-btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="k-btn" onClick={insert}>
            Insert project
          </button>
        </>
      }
    >
      <div className="cpe-tpl" role="radiogroup" aria-label="Starting point">
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={t.id === picked}
            className={`t${t.id === picked ? " on" : ""}`}
            onClick={() => {
              setPicked(t.id);
              setError(null);
            }}
            onDoubleClick={insert}
          >
            <i>{t.tag}</i>
            <b>{t.name}</b>
            <small>{t.summary}</small>
          </button>
        ))}
      </div>
      <form
        className="cpe-tpl-fields"
        onSubmit={(event) => {
          event.preventDefault();
          insert();
        }}
      >
        <div className="k-fld">
          <label htmlFor="cpt-title">Project name</label>
          <input {...fieldProps("slug")} id="cpt-title" className="k-inp" value={title} placeholder="msqueue" onChange={(event) => setTitle(event.target.value)} />
        </div>
        {template.asksForFile && (
          <div className="k-fld">
            <label htmlFor="cpt-file">First file</label>
            <input {...fieldProps("code")} id="cpt-file" className="k-inp mono" value={firstFile} placeholder="src/main.rs" onChange={(event) => setFirstFile(event.target.value)} />
          </div>
        )}
        <button type="submit" hidden />
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}
    </Dialog>
  );
}
