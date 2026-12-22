"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";

/** What a result says about itself while it is folded, and whether there is nothing left in it to decide. */
export type ResultStatus = { line: string; finished: boolean };

/** "4 of 7 fixes left", as a folded card says it. */
export const leftOf = (open: number, total: number, what: string) => (total === 0 ? "nothing found" : open === 0 ? `all ${total} decided` : `${open} of ${total} ${what} left`);

type ResultPlace = { fold: () => void; close: () => void; report: (status: ResultStatus) => void };

/** The place in the AI tab's results a card is drawn in. */
export const ResultContext = createContext<ResultPlace | null>(null);

/** The head of a tool's card: its name, its facts, and Fold and Close when it sits among the AI tab's results. */
export function ResultHead({ title, line, finished = false, children }: { title: string; children?: ReactNode } & Pick<ResultStatus, "line"> & Partial<ResultStatus>) {
  const place = useContext(ResultContext);
  const report = place?.report;
  useEffect(() => {
    report?.({ line, finished });
  }, [report, line, finished]);
  return (
    <div className="ph">
      <span>{title}</span>
      <span className="sp" />
      {children}
      {place && (
        <span className="ed-res-b">
          <button type="button" aria-label="Fold this result" data-tip="Fold" onClick={place.fold}>
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 6.5 8 10.5 12 6.5" />
            </svg>
          </button>
          <button type="button" aria-label="Close this result" data-tip="Close" onClick={place.close}>
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" />
            </svg>
          </button>
        </span>
      )}
    </div>
  );
}
