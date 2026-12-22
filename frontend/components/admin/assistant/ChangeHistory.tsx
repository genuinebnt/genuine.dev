"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { handToAssistant } from "../../../lib/agent/dock";
import { CHANGED_RUNS_PAGE, listChangedRuns, type ChangedRun } from "../../../lib/agent/journal";
import { formatDateTime } from "../../../lib/dates";
import { HeaderPlace } from "../../header/HeaderPlace";
import RefreshButton from "../../ui/RefreshButton";
import Changes from "./Changes";
import { failureWords } from "../../../lib/failureWords";

/**
 * Everything the assistant changed, across every conversation and routine, the latest first (docs/AGENT-PLAN.md §56). Each run
 * is the same "What changed" card its answer carries, so Undo, Undo to here and Undo run work here too.
 */
export default function ChangeHistory() {
  const router = useRouter();
  const pathname = usePathname();
  const [runs, setRuns] = useState<ChangedRun[] | null>(null);
  // Counts the refreshes: each one starts the cards again, so they read what stands now.
  const [fresh, setFresh] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(async (after?: ChangedRun, signal?: AbortSignal) => {
    setBusy(true);
    try {
      const page = await listChangedRuns(after, signal);
      setRuns((shown) => (after && shown ? [...shown, ...page] : page));
      if (!after) setFresh((count) => count + 1);
      setMore(page.length === CHANGED_RUNS_PAGE);
      setFailed(null);
    } catch (error) {
      if (!signal?.aborted) setFailed(failureWords(error, "The changes couldn’t be loaded. Try again in a moment."));
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(undefined, controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <div className="ag-page ag-inbox">
      <HeaderPlace here="Assistant" />
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin/assistant">Assistant</Link>
            <i>/</i>
            <span>Changes</span>
          </div>
          <h1 className="ly-h1">Changes</h1>
          <p className="ly-sub">What the assistant changed, across all your conversations. Undo puts back what was there, unless you edited it since.</p>
        </div>
        <RefreshButton onRefresh={() => load()} />
      </div>
      {failed && (
        <p className="err" role="alert">
          {failed}
        </p>
      )}
      {runs === null && !failed && <p className="ag-cnt">Loading…</p>}
      {runs?.length === 0 && <p className="ag-cnt">Nothing yet. When the assistant changes something, it shows here with Undo.</p>}
      {runs?.map((item) => {
        const { thread } = item;
        const name = item.question ?? (item.routine ? `Routine “${item.routine}”` : "Outside a conversation");
        return (
          <Changes
            key={`${item.run} ${fresh}`}
            runs={[item.run]}
            heading={
              <div className="g run">
                {thread ? (
                  <button type="button" className="ask" onClick={() => handToAssistant({ thread }, pathname, (href) => router.push(href))}>
                    {name}
                  </button>
                ) : (
                  <span className="ask">{name}</span>
                )}
                <span className="sp" />
                <time dateTime={item.last_at}>{formatDateTime(item.last_at, { local: true })}</time>
              </div>
            }
          />
        );
      })}
      {more && (
        <button type="button" className="k-btn sm" disabled={busy} onClick={() => void load(runs?.at(-1))}>
          Show earlier
        </button>
      )}
    </div>
  );
}
