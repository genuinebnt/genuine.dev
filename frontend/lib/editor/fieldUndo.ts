import type { EditorFields } from "./formState";

/** Fields one accepted suggestion wrote: what they said before, what it wrote, and how many edits of the body could be undone then. */
export type FieldEdit = { before: Partial<EditorFields>; after: Partial<EditorFields>; depth: number };

/** Whether a field still says what the suggestion wrote. */
export function fieldStillHolds(edit: FieldEdit, fields: EditorFields, key: keyof EditorFields): boolean {
  return fields[key] === edit.after[key];
}

/**
 * The accepted suggestion ⌘Z should take back, or null when it belongs to something else: the body was edited since (its own
 * undo comes first), the fields were changed by hand, or the key was pressed in a text field this suggestion did not write.
 */
export function undoTarget(edits: FieldEdit[], fields: EditorFields, depth: number, typedInto: string | null): FieldEdit | null {
  const last = edits.findLast((edit) => (Object.keys(edit.after) as (keyof EditorFields)[]).some((key) => fieldStillHolds(edit, fields, key)));
  if (!last || depth > last.depth) return null;
  if (typedInto !== null && !Object.values(last.after).some((value) => value === typedInto)) return null;
  return last;
}
