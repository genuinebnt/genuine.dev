import { Extension } from "@tiptap/core";

/** What NodeViews ask of the workspace around them; the workspace fills these in. */
export type EditorBridge = {
  explainCode: (code: string, language: string) => void;
  /** The assistant, for code project files, whose text area has no editor session of its own. */
  codeAssist: CodeAssistHandle;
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

/** Lets a NodeView (rendered by TipTap, outside the workspace's props) reach the workspace. */
export const Bridge = Extension.create<Record<string, never>, EditorBridge>({
  name: "bridge",
  addStorage() {
    return { explainCode: () => {}, codeAssist: { ask: () => Promise.reject(new Error("The assistant is not ready")), failed: () => {} } };
  },
});
