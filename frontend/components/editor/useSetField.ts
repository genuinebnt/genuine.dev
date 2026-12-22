import { useCallback } from "react";
import { runAction } from "../../lib/actions/registry";
import type { EditorFields } from "../../lib/editor/formState";

/** Changes one of the document's fields, through the same action the palette and the assistant go by. */
export function useSetField() {
  return useCallback(<Key extends keyof EditorFields>(key: Key, value: EditorFields[Key]) => void runAction("editor.setFields", { fields: { [key]: value } }), []);
}
