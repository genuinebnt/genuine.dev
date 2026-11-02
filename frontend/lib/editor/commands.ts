/** What the ⌘K palette can ask the open editor to do; `EditorWorkspace` listens. */

export const EDITOR_COMMAND_EVENT = "editor-command";

export type EditorCommand = "publish" | "schedule" | "unpublish" | "preview" | "save" | "typewriter";

export function sendEditorCommand(command: EditorCommand): void {
  window.dispatchEvent(new CustomEvent<EditorCommand>(EDITOR_COMMAND_EVENT, { detail: command }));
}

export const EDITOR_INSERT_EVENT = "editor-insert";

/** Puts Markdown at the cursor of the open editor; `EditorWorkspace` listens. */
export function insertIntoEditor(markdown: string): void {
  window.dispatchEvent(new CustomEvent<string>(EDITOR_INSERT_EVENT, { detail: markdown }));
}
