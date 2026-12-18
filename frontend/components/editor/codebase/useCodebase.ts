"use client";

import { useCallback, useMemo } from "react";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { applyAll, type CommandError, type ProjectCommand } from "../../../lib/codeProject/commands";
import { fromWire, toWire, type LoadedProject } from "../../../lib/codeProject/codec";

export type RunResult = { readonly ok: true } | { readonly ok: false; readonly error: CommandError };

export interface Codebase {
  /** The block as the form's model, or `null` when the text holds no project. */
  readonly loaded: LoadedProject | null;
  /**
   * Applies commands as one edit: either all of them or, when one is refused, none. The block's Markdown
   * is rewritten by the renderer's codec and handed to `commit`, so one call is one editor transaction
   * and one undo step.
   */
  readonly run: (commands: ProjectCommand | readonly ProjectCommand[]) => RunResult;
}

/** Reads a `:::codebase` block's source into the project model and writes commands back to it. */
export function useCodebase(source: string, commit: (source: string) => void): Codebase {
  const loaded = useMemo(() => {
    const parsed = loadedRenderer().parseCodebase(source);
    return parsed ? fromWire(parsed) : null;
  }, [source]);

  const run = useCallback<Codebase["run"]>(
    (commands) => {
      if (!loaded || loaded.problems.length > 0) {
        return { ok: false, error: { code: "InvalidValue", message: "This block can only be edited as source" } };
      }
      const result = applyAll(loaded.project, Array.isArray(commands) ? commands : [commands as ProjectCommand]);
      if (!result.ok) return { ok: false, error: result.error };
      try {
        const markdown = loadedRenderer().writeCodebase(toWire(result.project));
        if (markdown !== source) commit(markdown);
        return { ok: true };
      } catch {
        return { ok: false, error: { code: "InvalidValue", message: "The renderer couldn't write this project" } };
      }
    },
    [loaded, source, commit],
  );

  return { loaded, run };
}
