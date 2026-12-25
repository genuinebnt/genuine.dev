"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import type { EditorFields } from "../../lib/editor/formState";
import { fieldStillHolds, undoTarget, type FieldEdit } from "../../lib/editor/fieldUndo";
import type { Toast } from "./useEditorSession";

/**
 * Undo for what the assistant writes into a field. The editor's own history only knows the body, so an accepted title or
 * summary replaced the author's words for good. ⌘Z takes back whichever came last, the field or the body's own edit, and the
 * notice offers the same as a button.
 */
export function useFieldUndo(deps: {
  editor: Editor;
  fieldsRef: RefObject<EditorFields>;
  setFields: (next: (current: EditorFields) => EditorFields) => void;
  edited: () => void;
  notify: (toast: Omit<Toast, "id">) => void;
}) {
  const { editor, fieldsRef, setFields, edited, notify } = deps;
  const taken = useRef<FieldEdit[]>([]);

  const takeBack = useCallback(
    (edit: FieldEdit) => {
      taken.current = taken.current.filter((other) => other !== edit);
      // Only the fields that still say what was accepted go back; words typed since are the author's.
      setFields((current) => ({ ...current, ...Object.fromEntries(Object.entries(edit.before).filter(([key]) => fieldStillHolds(edit, current, key as keyof EditorFields))) }));
      edited();
    },
    [setFields, edited],
  );

  /** Writes fields the author accepted from a suggestion, as one step that can be taken back. */
  const takeFields = useCallback(
    (after: Partial<EditorFields>, notice: { text: string; detail?: string }) => {
      const current = fieldsRef.current;
      const before = Object.fromEntries(Object.keys(after).map((key) => [key, current[key as keyof EditorFields]])) as Partial<EditorFields>;
      const edit: FieldEdit = { before, after, depth: undoDepth(editor.state) };
      taken.current.push(edit);
      // Several can be accepted in one go, before the next render.
      fieldsRef.current = { ...current, ...after };
      setFields((latest) => ({ ...latest, ...after }));
      edited();
      notify({ icon: "star", tone: "var(--vio)", ...notice, action: { label: "Undo", run: () => takeBack(edit) } });
    },
    [editor, fieldsRef, setFields, edited, notify, takeBack],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "z") return;
      const field = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement ? event.target.value : null;
      const edit = undoTarget(taken.current, fieldsRef.current, undoDepth(editor.state), field);
      if (!edit) return;
      event.preventDefault();
      event.stopPropagation();
      takeBack(edit);
    };
    // Before the editor's own keymap, which would undo an older edit of the body instead.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [editor, fieldsRef, takeBack]);

  return takeFields;
}
