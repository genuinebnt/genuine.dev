/** What the ⌘K palette can ask the open editor to do; `EditorWorkspace` listens. */

export const EDITOR_COMMAND_EVENT = "editor-command";

export type EditorCommand = "publish" | "schedule" | "unpublish" | "preview" | "save" | "typewriter";

export function sendEditorCommand(command: EditorCommand): void {
  window.dispatchEvent(new CustomEvent<EditorCommand>(EDITOR_COMMAND_EVENT, { detail: command }));
}
