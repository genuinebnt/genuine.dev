"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { runAction } from "../../lib/actions/registry";
import { ALT_INSTRUCTION, DESCRIBE_INSTRUCTION } from "../../lib/editor/blockActions";
import { imageContext, unquote } from "./aiTasks";
import { failureWords } from "../../lib/failureWords";

/** Alt text is one sentence, a description for a screen reader is longer; both are written into the image's `alt`. */
export type ImageAssistKind = "alt" | "describe";

export type ImageAssistState =
  | { phase: "idle" }
  | { phase: "working"; pos: number; kind: ImageAssistKind }
  | { phase: "ready"; pos: number; kind: ImageAssistKind; src: string; current: string; proposed: string; tweaks: string[] }
  | { phase: "failed"; pos: number; kind: ImageAssistKind; message: string };

/**
 * Alt text and screen-reader descriptions for an image (S5): the model sees the file name and the text around the image,
 * not the picture, so the card says so. Nothing is written until Use; an image that moved or was replaced meanwhile is
 * found again by its file name or the proposal is dropped.
 */
export function useImageAssist(deps: {
  editor: Editor | null;
  ask: (instruction: string, text: string) => Promise<string>;
  aiFailed: (error: unknown) => void;
}) {
  const { editor, ask, aiFailed } = deps;
  const [state, setState] = useState<ImageAssistState>({ phase: "idle" });
  const latest = useRef(0);

  const run = useCallback(
    async (pos: number, kind: ImageAssistKind, tweaks: string[] = []) => {
      const image = editor?.state.doc.nodeAt(pos);
      if (!editor || image?.type.name !== "image") return;
      const ticket = ++latest.current;
      setState({ phase: "working", pos, kind });
      try {
        const base = kind === "alt" ? ALT_INSTRUCTION : DESCRIBE_INSTRUCTION;
        const instruction = tweaks.length ? `${base} Also: ${tweaks.join("; ")}.` : base;
        const proposed = unquote(await ask(instruction, imageContext(editor.state.doc, pos)));
        if (ticket !== latest.current) return;
        if (!proposed) throw new Error("The assistant gave no text");
        setState({ phase: "ready", pos, kind, src: String(image.attrs.src ?? ""), current: String(image.attrs.alt ?? ""), proposed, tweaks });
      } catch (error) {
        if (ticket !== latest.current) return;
        aiFailed(error);
        setState({ phase: "failed", pos, kind, message: failureWords(error, "The assistant could not answer") });
      }
    },
    [editor, ask, aiFailed],
  );

  const close = useCallback(() => {
    latest.current += 1;
    setState({ phase: "idle" });
  }, []);

  const tweak = useCallback(
    (text: string) => {
      if (state.phase === "ready") void run(state.pos, state.kind, [...state.tweaks, text]);
    },
    [state, run],
  );

  /** Writes the proposal as the image's alt text, one undo step. False when the image is no longer where it was. */
  const use = useCallback(() => {
    if (!editor || state.phase !== "ready") return false;
    const node = editor.state.doc.nodeAt(state.pos);
    if (node?.type.name !== "image" || String(node.attrs.src ?? "") !== state.src) {
      setState({ phase: "failed", pos: state.pos, kind: state.kind, message: "The image moved or changed, so nothing was applied. Select it and ask again." });
      return false;
    }
    runAction("editor.setBlock", { pos: state.pos, attributes: { alt: state.proposed } });
    setState({ phase: "idle" });
    return true;
  }, [editor, state]);

  return { state, run, close, tweak, use };
}
