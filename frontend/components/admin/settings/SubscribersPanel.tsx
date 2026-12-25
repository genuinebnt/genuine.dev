"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLoadError } from "../../../hooks/useLoadError";
import {
  adminExportSubscribers,
  adminRemoveSubscriber,
  adminSubscribers,
  failureReason,
  type ListedSubscriber,
  type SubscriberPage,
  type SubscriberStanding,
} from "../../../lib/admin/client";
import { formatDay } from "../../../lib/dates";
import { saveFile } from "../../../lib/saveFile";
import { showToast } from "../../../lib/toast";
import { useConfirm } from "../../ui/ConfirmDialog";
import EmptyState from "../../ui/EmptyState";
import { Typeahead } from "../../ui/Typeahead";
import LoadError from "../LoadError";
import Segmented from "../../ui/Segmented";
import { RowsWaiting } from "@/components/ui/Skeleton";

const COLUMNS = { "--cols": "minmax(0,1.4fr) minmax(0,1.2fr) 70px 110px 80px" } as CSSProperties;
/** Long enough that a typed address is one question to the server, not one per letter. */
const TYPING_MS = 200;

/** Settings → Newsletter → Subscribers (docs/redesign `AdminTools`, section 1): who gets the emails, found, removed or exported. */
export default function SubscribersPanel({ onCounted }: { onCounted: (confirmed: number) => void }) {
  const confirm = useConfirm();
  const [find, setFind] = useState("");
  const [standing, setStanding] = useState<SubscriberStanding>("all");
  const [page, setPage] = useState<SubscriberPage | null>(null);
  const [busy, setBusy] = useState(false);
  const { reason: loadError, failed, loaded } = useLoadError();
  // Only the newest question's answer is shown, however the answers arrive.
  const asked = useRef(0);

  const load = useCallback(
    (from: ListedSubscriber[] = []) => {
      const question = ++asked.current;
      return adminSubscribers(find.trim(), standing, from.length).then(
        (found) => {
          if (question !== asked.current) return;
          loaded();
          setPage({ ...found, subscribers: [...from, ...found.subscribers] });
          onCounted(found.confirmed);
        },
        (failure) => question === asked.current && failed(failure),
      );
    },
    [failed, find, loaded, onCounted, standing],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [load]);

  const suggestions = useMemo(() => (page?.subscribers ?? []).map(({ email }) => ({ value: email })), [page]);

  const remove = async (who: ListedSubscriber) => {
    const yes = await confirm({
      title: `Remove ${who.email}?`,
      body: "They stop getting email now, and their address is erased from the send log too. They can sign up again.",
      confirmLabel: "Remove and erase",
      cancelLabel: "Keep",
      danger: true,
    });
    if (!yes) return;
    setBusy(true);
    try {
      await adminRemoveSubscriber(who.id);
      showToast({ text: "Removed from the list", detail: "Their address is erased from the send log" });
      await load();
    } catch (failure) {
      showToast({ tone: "error", text: "Not removed", detail: failureReason(failure, "Try again.") });
    } finally {
      setBusy(false);
    }
  };

  const exportAll = async () => {
    setBusy(true);
    try {
      saveFile(await adminExportSubscribers(), `subscribers-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (failure) {
      showToast({ tone: "error", text: "Nothing exported", detail: failureReason(failure, "Try again.") });
    } finally {
      setBusy(false);
    }
  };

  const everyone = page ? page.confirmed + page.waiting : 0;
  const count = (n: number) => (page ? ` ${n.toLocaleString("en")}` : "");
  const left = page ? page.matching - page.subscribers.length : 0;
  return (
    <section className="ly-pn set-pn" id="subscribers" aria-label="Subscribers">
      <h5 className="ly-pnh">
        <span>Subscribers</span>
        <span>newest first</span>
      </h5>
      <div className="ad-bar">
        <label className="k-srch">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5 14 14" />
          </svg>
          <Typeahead listsMatches value={find} onChange={setFind} items={suggestions} placeholder="Find an address…" aria-label="Find an address" />
        </label>
        <Segmented
          label="Show"
          value={standing}
          options={[
            { value: "all", label: `All${count(everyone)}` },
            { value: "confirmed", label: `Confirmed${count(page?.confirmed ?? 0)}` },
            { value: "waiting", label: `Waiting${count(page?.waiting ?? 0)}` },
          ]}
          onChange={setStanding}
        />
        <button type="button" className="k-btn xs" disabled={busy || everyone === 0} onClick={() => void exportAll()}>
          Export CSV
        </button>
      </div>
      {!page ? (
        loadError ? <LoadError title="The list could not be loaded" reason={loadError} onRetry={() => void load()} /> : <RowsWaiting of="the subscribers" height={44} />
      ) : page.subscribers.length === 0 ? (
        everyone === 0 ? (
          <EmptyState title="Nobody has signed up yet" query="subscribers" text="Readers who subscribe or follow a series appear here." />
        ) : (
          <EmptyState title="No address matches" text="Clear the search or pick All to see everyone." />
        )
      ) : (
        <div className="ad-list">
          <div className="ad-row wide h" style={COLUMNS}>
            <span>Address</span>
            <span>What they get</span>
            <span>Since</span>
            <span />
            <span />
          </div>
          {page.subscribers.map((who) => (
            <div key={who.id} className="ad-row wide" style={COLUMNS}>
              <span>
                <b>{who.email}</b>
              </span>
              <span>{who.confirmed ? who.gets : "Has not clicked the confirmation yet"}</span>
              <span className="n">{formatDay(who.since, { local: true })}</span>
              <span>
                <span className={`k-pill c ${who.confirmed ? "k-st-pub" : "k-st-draft"}`}>{who.confirmed ? "Confirmed" : "Waiting"}</span>
              </span>
              <span className="r">
                <button type="button" className="k-btn xs" disabled={busy} aria-label={`Remove ${who.email}`} onClick={() => void remove(who)}>
                  Remove
                </button>
              </span>
            </div>
          ))}
          {left > 0 && (
            <button type="button" className="k-btn xs ad-more" onClick={() => void load(page.subscribers)}>
              Show more ({left.toLocaleString("en")} left)
            </button>
          )}
        </div>
      )}
    </section>
  );
}
