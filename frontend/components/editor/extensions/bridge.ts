import { Extension } from "@tiptap/core";
import type { AnswerBy } from "../../../lib/admin/client";

/** What NodeViews ask of the workspace around them; the workspace fills these in. */
export type EditorBridge = {
  explainCode: (code: string, language: string) => void;
  /** Runs a tool on the code block at `pos`, with one of its lines in mind, and puts what comes back after the block. */
  codeTool: (tool: "draw" | "test", pos: number, line: number | null) => void;
  /** Puts away what covers the page on a phone, for something new on it to be seen. */
  uncoverPage: () => void;
  /** The assistant, for blocks that ask from inside themselves: code project files and drawings. */
  assist: AssistHandle;
  /** Escape in the text when nothing else wanted it; says whether it did anything (Zen ends on it). */
  escape: () => boolean;
};

/** The text on either side of what is asked about; `isSection` when it is the whole section, which a block cannot be judged without. */
export type Around = { before: string; after: string; isSection?: boolean };

/** One item of the draft as the thing asked about: what kind of block it is or is to become (none when that is open, or when an answer did not
 * pass and is asked for again), and who hears which model answered. */
export type ItemAsked = { kind: string | null; told: (by: AnswerBy) => void };

export type AssistHandle = {
  /** Why nothing can be asked now (no model, budget spent), or `null`. */
  unavailable: string | null;
  /** Whether the model reads pictures. */
  seesPictures: boolean;
  /** Whether the owner's privacy setting keeps the section around a block from the model. */
  hidesSection: boolean;
  /** Lets the section go with a block from now on; rejects when that could not be saved. */
  showSection: () => Promise<void>;
  /** One plain-text answer for `instruction` about `text`, with the text `around` it for context and up to two `pictures` as base64; rejects when the model or the budget refuses. */
  ask: (instruction: string, text: string, around?: Around, signal?: AbortSignal, pictures?: string[], item?: ItemAsked) => Promise<string>;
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
    return { explainCode: () => {}, codeTool: () => {}, uncoverPage: () => {}, assist: { unavailable: "The assistant is not ready", seesPictures: false, hidesSection: false, showSection: () => Promise.resolve(), ask: () => Promise.reject(new Error("The assistant is not ready")), failed: () => {} }, escape: () => false };
  },
  addKeyboardShortcuts() {
    return { Escape: () => this.storage.escape() };
  },
});
