"use client";

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { failureWords } from "../../../lib/failureWords";

/** What one panel tells Settings about its edits; the save bar adds the panels up. */
export type DraftState = {
  changes: number;
  saving: boolean;
  error: string | null;
  /** Why the saved values could not be read. The panel then holds the built-in ones, which nobody may see as theirs or save. */
  unread: string | null;
  /** The saved values are still on their way: what the panel holds is not yet anybody's. */
  waiting: boolean;
};
export type DraftHandlers = { save?: () => Promise<unknown> | void; discard?: () => void; readAgain?: () => void };
type Report = (id: string, state: DraftState | null, handlers?: MutableRefObject<DraftHandlers>) => void;

/** The total across panels and what the bar's buttons do. */
export type DraftSummary = DraftState & { unsaved: boolean; saveAll: () => Promise<void>; discardAll: () => void; readAgain: () => void };

const ReportContext = createContext<Report | null>(null);
const SummaryContext = createContext<DraftSummary | null>(null);

/**
 * Sits above every Settings page (`app/admin/settings/layout.tsx`) so a panel's edits are still counted while the
 * page renders its frame, and a page that unmounts takes its edits with it.
 */
export function SettingsDraftProvider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const handlers = useRef(new Map<string, MutableRefObject<DraftHandlers>>());

  const report = useCallback<Report>((panelId, state, panelHandlers) => {
    if (state && panelHandlers) handlers.current.set(panelId, panelHandlers);
    else handlers.current.delete(panelId);
    setDrafts((current) => {
      const before = current[panelId];
      if (!state) {
        if (!before) return current;
        const rest = { ...current };
        delete rest[panelId];
        return rest;
      }
      if (before && before.changes === state.changes && before.saving === state.saving && before.error === state.error && before.unread === state.unread && before.waiting === state.waiting) return current;
      return { ...current, [panelId]: state };
    });
  }, []);

  const summary = useMemo<DraftSummary>(() => {
    const panels = Object.entries(drafts);
    const changes = panels.reduce((sum, [, draft]) => sum + draft.changes, 0);
    const error = panels.find(([, draft]) => draft.error)?.[1].error ?? null;
    return {
      changes,
      saving: panels.some(([, draft]) => draft.saving),
      error,
      unread: panels.find(([, draft]) => draft.unread)?.[1].unread ?? null,
      waiting: panels.some(([, draft]) => draft.waiting),
      unsaved: changes > 0 || error !== null,
      saveAll: async () => {
        for (const [panelId, draft] of panels) {
          if (draft.changes > 0 || draft.error) await handlers.current.get(panelId)?.current.save?.();
        }
      },
      discardAll: () => {
        for (const [panelId, draft] of panels) if (draft.changes > 0) handlers.current.get(panelId)?.current.discard?.();
      },
      readAgain: () => {
        for (const [panelId, draft] of panels) if (draft.unread) handlers.current.get(panelId)?.current.readAgain?.();
      },
    };
  }, [drafts]);

  return (
    <ReportContext.Provider value={report}>
      <SummaryContext.Provider value={summary}>{children}</SummaryContext.Provider>
    </ReportContext.Provider>
  );
}

/** The frame reads the total to draw the save bar and to guard leaving. */
export function useDraftSummary(): DraftSummary {
  const summary = useContext(SummaryContext);
  if (!summary) throw new Error("Settings pages need <SettingsDraftProvider> above them");
  return summary;
}

/**
 * Joins a panel to the one save bar (M223): the panel says how many fields differ and how to save or discard them;
 * the frame shows "2 changes · Discard · Save ⌘S" while anything is unsaved and asks before leaving.
 */
export function useSettingsDraft({
  changes,
  saving,
  error,
  onSave,
  onDiscard,
}: Pick<DraftState, "changes" | "saving" | "error"> & { onSave: () => Promise<unknown> | void; onDiscard: () => void }) {
  useReport({ changes, saving, error, unread: null, waiting: false }, { save: onSave, discard: onDiscard });
}

/**
 * Reads what is saved when a panel opens. Until the answer is there the frame shows grey rows in place of every panel, and when it
 * fails the reason with Try again, because a form with its built-in values would show them as the owner's and save them. Returns the
 * read, to run it again.
 */
export function useSettingsRead(load: () => Promise<unknown>): () => void {
  const [unread, setUnread] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(true);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  const read = useCallback(() => {
    void latest
      .current()
      .then(
        () => setUnread(null),
        (reason: unknown) => setUnread(failureWords(reason, "Something went wrong on the server. Try again in a moment.")),
      )
      .finally(() => setWaiting(false));
  }, []);
  useEffect(read, [read]);
  useReport({ changes: 0, saving: false, error: null, unread, waiting }, { readAgain: read });
  return read;
}

function useReport({ changes, saving, error, unread, waiting }: DraftState, does: DraftHandlers) {
  const report = useContext(ReportContext);
  const id = useId();
  const handlers = useRef(does);
  useEffect(() => {
    handlers.current = does;
  });
  // Before the page is painted, so the built-in values are never seen.
  useLayoutEffect(() => {
    report?.(id, { changes, saving, error, unread, waiting }, handlers);
  }, [report, id, changes, saving, error, unread, waiting]);
  useEffect(() => () => report?.(id, null), [report, id]);
}
