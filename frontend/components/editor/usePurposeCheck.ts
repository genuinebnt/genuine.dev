"use client";

import { useCallback, useRef, useState } from "react";
import { compareInstruction, compareMaterial, readComparison, type PurposeReport } from "../../lib/editor/purposeCheck";
import type { EditorSession } from "./useEditorSession";

export type PurposeCheck = {
  asking: boolean;
  report: PurposeReport | null;
  compare: () => Promise<void>;
  stop: () => void;
  clear: () => void;
  /** Takes away the line suggested for `heading`, kept or not. */
  settle: (heading: string) => void;
};

/** Compares the draft with its purpose lines when the author asks, and holds the marks while the panel is closed or swapped. */
export function usePurposeCheck(session: EditorSession): PurposeCheck {
  const { editor, fields, ask, aiFailed } = session;
  const [report, setReport] = useState<PurposeReport | null>(null);
  const [asking, setAsking] = useState(false);
  const request = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setAsking(false);
  }, []);
  const compare = useCallback(async () => {
    const { doc } = editor.state;
    const own = new AbortController();
    request.current?.abort();
    request.current = own;
    setAsking(true);
    try {
      const answer = await ask(compareInstruction(), compareMaterial(doc, fields.promise), { before: "", after: "" }, own.signal);
      if (own.signal.aborted) return;
      const found = readComparison(answer, doc, fields.promise);
      if (!found) throw new Error("The answer could not be read. Nothing was marked; try again.");
      setReport(found);
    } catch (error) {
      if (!own.signal.aborted) aiFailed(error);
    } finally {
      if (request.current === own) {
        request.current = null;
        setAsking(false);
      }
    }
  }, [editor, fields.promise, ask, aiFailed]);
  const clear = useCallback(() => setReport(null), []);
  const settle = useCallback((heading: string) => setReport((current) => current && { ...current, suggested: new Map([...current.suggested].filter(([key]) => key !== heading)) }), []);
  return { asking, report, compare, stop, clear, settle };
}
