import { Extension } from "@tiptap/core";

/** What NodeViews ask of the workspace around them; the workspace fills these in. */
export type EditorBridge = {
  explainCode: (code: string, language: string) => void;
  /** The assistant, for code project files, whose text area has no editor session of its own. */
  codeAssist: CodeAssistHandle;
  /** Escape in the text when nothing else wanted it; says whether it did anything (Zen ends on it). */
  escape: () => boolean;
};

export type CodeAssistHandle = {
  /** One plain-text answer for `instruction` about `text`; rejects when the model or the budget refuses. */
  ask: (instruction: string, text: string) => Promise<string>;
  /** Says an ask failed, the way the rest of the editor does. */
  failed: (error: unknown) => void;
};

declare module "@tiptap/core" {
  interface Storage {
    bridge: EditorBridge;
    typewriter: { enabled: boolean };
    smartQuotes: { enabled: boolean };
  }
}

/** Lets a NodeView (rendered by TipTap, outside the workspace's props) reach the workspace, and the workspace hear Escape. */
export const Bridge = Extension.create<Record<string, never>, EditorBridge>({
  name: "bridge",
  // Below every other extension, so a waiting suggestion or ghost text takes Escape first.
  priority: 1,
  addStorage() {
    return { explainCode: () => {}, codeAssist: { ask: () => Promise.reject(new Error("The assistant is not ready")), failed: () => {} }, escape: () => false };
  },
  addKeyboardShortcuts() {
    return { Escape: () => this.storage.escape() };
  },
});
