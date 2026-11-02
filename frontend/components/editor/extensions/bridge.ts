import { Extension } from "@tiptap/core";

/** What NodeViews ask of the workspace around them; the workspace fills these in. */
export type EditorBridge = {
  explainCode: (code: string, language: string) => void;
};

declare module "@tiptap/core" {
  interface Storage {
    bridge: EditorBridge;
    typewriter: { enabled: boolean };
  }
}

/** Lets a NodeView (rendered by TipTap, outside the workspace's props) reach the workspace. */
export const Bridge = Extension.create<Record<string, never>, EditorBridge>({
  name: "bridge",
  addStorage() {
    return { explainCode: () => {} };
  },
});
