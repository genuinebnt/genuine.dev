import { useSyncExternalStore } from "react";

/**
 * What the writer is looking at in the code project being edited: the open file, the step picked and
 * where the cursor is. The block's form and the Block tab beside it are two components of one editor
 * session, so they share this instead of each keeping a copy. Only the selected block is edited, so one
 * value is enough; the form clears it when it closes.
 */
export interface CodebaseUi {
  readonly activePath: string | null;
  readonly stepId: string | null;
  /** 1-based line and column of the cursor, and the lines the selection covers. */
  /** The import dialog is open: asked for from the explorer, the palette or the Block tab, shown by the form. */
  readonly importing: boolean;
  /** The project editor popup is open over the page. */
  readonly expanded: boolean;
  readonly cursor: { readonly line: number; readonly col: number; readonly fromLine: number; readonly toLine: number };
}

export const CLOSED_UI: CodebaseUi = { activePath: null, stepId: null, importing: false, expanded: false, cursor: { line: 1, col: 1, fromLine: 1, toLine: 1 } };

let current: CodebaseUi = CLOSED_UI;
const listeners = new Set<() => void>();

export function getCodebaseUi(): CodebaseUi {
  return current;
}

export function setCodebaseUi(patch: Partial<CodebaseUi>): void {
  const next = { ...current, ...patch };
  const same = next.activePath === current.activePath && next.stepId === current.stepId && next.importing === current.importing && next.expanded === current.expanded && next.cursor === current.cursor;
  if (same) return;
  current = next;
  listeners.forEach((listener) => listener());
}

export function useCodebaseUi(): CodebaseUi {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getCodebaseUi,
    () => CLOSED_UI,
  );
}
