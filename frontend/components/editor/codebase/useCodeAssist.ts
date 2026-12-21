"use client";

import { useCallback, useRef, useState } from "react";
import { codeFromAnswer, commentsOnlyWarning, CODE_EDITS, fixErrorInstruction } from "../../../lib/editor/codeActions";
import type { CodeAssistHandle } from "../extensions/bridge";

/** A proposed replacement of one stretch of a file's text, held until the author accepts or rejects it. */
export type CodeProposal =
  | { phase: "working"; label: string }
  | { phase: "failed"; label: string; message: string }
  | { phase: "ready"; label: string; from: number; to: number; original: string; proposed: string; warning: string | null };

/** What the code project's selection bubble can ask for: the registry's two in-place edits, and a fix for a pasted error. */
export type CodeAssistAction = "add-comments" | "tighten-code" | { error: string };

/**
 * The assistant's edit of a selection in a code project file (AGENT-PLAN §64.1 S4): ask, hold the answer as a proposal,
 * and leave applying it to the text area, which owns the file's text and its cursor.
 */
export function useCodeAssist(getHandle: (() => CodeAssistHandle) | undefined, language: string | null) {
  const [proposal, setProposal] = useState<CodeProposal | null>(null);
  // A newer ask, or a close, makes an older answer irrelevant when it lands.
  const generation = useRef(0);

  const run = useCallback(
    async (action: CodeAssistAction, from: number, to: number, original: string) => {
      const handle = getHandle?.();
      if (!handle) return;
      const edit = typeof action === "string" ? CODE_EDITS.find((candidate) => candidate.id === action) : undefined;
      const label = edit?.label ?? "Fix this error";
      const instruction = typeof action === "string" ? edit?.instruction : fixErrorInstruction(action.error);
      if (!instruction) return;
      const mine = ++generation.current;
      setProposal({ phase: "working", label });
      try {
        const answer = codeFromAnswer(await handle.ask(instruction, original));
        if (mine !== generation.current) return;
        const warning = action === "add-comments" ? commentsOnlyWarning(original, answer, language) : null;
        setProposal({ phase: "ready", label, from, to, original, proposed: answer, warning });
      } catch (error) {
        if (mine !== generation.current) return;
        handle.failed(error);
        setProposal({ phase: "failed", label, message: error instanceof Error ? error.message : "The assistant could not answer" });
      }
    },
    [getHandle, language],
  );

  const close = useCallback(() => {
    generation.current += 1;
    setProposal(null);
  }, []);

  return { proposal, run, close };
}
