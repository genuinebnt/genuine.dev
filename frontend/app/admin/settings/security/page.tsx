"use client";

import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingsList, { type ListSort } from "../../../../components/admin/settings/SettingsList";
import Disclosure from "../../../../components/ui/Disclosure";
import Segmented from "../../../../components/ui/Segmented";
import {
  AUDIT_PAGE,
  cspByDirective,
  describeEvent,
  eventTime,
  fetchAuditLog,
  fetchCspViolations,
  fetchRateLimits,
  releaseBlocked,
  waitLabel,
  type AuditEvent,
  type CspViolation,
  type RateLimitDashboard,
} from "../../../../lib/security";
import ErrorNote from "../../../../components/ui/ErrorNote";
import { failureReason } from "../../../../lib/admin/client";

type LogFilter = "all" | "login" | "changes" | "DELETE";

const FILTERS: { value: LogFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "login", label: "Sign-ins" },
  { value: "changes", label: "Changes" },
  { value: "DELETE", label: "Deletes" },
];

/** The server filters by a substring of the action; "changes" is every method that writes. */
function actionFilter(filter: LogFilter): string | undefined {
  if (filter === "all") return undefined;
  if (filter === "changes") return "/";
  return filter;
}

const LOG_SORTS: ListSort<AuditEvent>[] = [
  { id: "newest", label: "Newest first", compare: (a, b) => b.at.localeCompare(a.at) },
  { id: "oldest", label: "Oldest first", compare: (a, b) => a.at.localeCompare(b.at) },
];

const STATUS_CLASS: Record<number, string> = { 2: "s2", 3: "s3", 4: "s4", 5: "s5" };

function statusClass(status: number | undefined): string {
  return status ? (STATUS_CLASS[Math.floor(status / 100)] ?? "") : "";
}

/** How many addresses of one rule are listed before "Show all". */
const CSP_FIRST = 10;

function CspRows({ rows }: { rows: CspViolation[] }) {
  const [all, setAll] = useState(false);
  return (
    <div>
      {(all ? rows : rows.slice(0, CSP_FIRST)).map((row) => (
        <div className="sec-row" key={`${row.blocked_uri}|${row.document_path}`}>
          <div>
            <b>{row.blocked_uri}</b>
            <small>{row.document_path}</small>
          </div>
          <span className="k-num">{row.count.toLocaleString()}</span>
        </div>
      ))}
      {!all && rows.length > CSP_FIRST && (
        <button className="set-btn" type="button" onClick={() => setAll(true)}>
          Show all {rows.length}
        </button>
      )}
    </div>
  );
}

/** Settings → Security (docs/redesign `Security`): the audit log, rate-limit blocks and CSP reports. */
export default function SecuritySettingsPage() {
  const [filter, setFilter] = useState<LogFilter>("all");
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [limits, setLimits] = useState<RateLimitDashboard | null>(null);
  const [csp, setCsp] = useState<CspViolation[] | null>(null);
  const [sideFailed, setSideFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLog = useCallback(async (which: LogFilter, before?: string) => {
    try {
      const page = await fetchAuditLog({ action: actionFilter(which), before });
      setEvents((current) => (before ? [...(current ?? []), ...page] : page));
      setHasOlder(page.length === AUDIT_PAGE);
      setError(null);
    } catch (err) {
      setError(failureReason(err, "Try again in a moment."));
    }
  }, []);

  const loadSide = useCallback(async () => {
    const [dashboard, violations] = await Promise.all([
      fetchRateLimits().catch(() => null),
      fetchCspViolations().catch(() => null),
    ]);
    setLimits(dashboard);
    setCsp(violations);
    setSideFailed(dashboard === null || violations === null);
  }, []);

  useEffect(() => {
    void loadLog(filter);
  }, [filter, loadLog]);
  useEffect(() => {
    void loadSide();
  }, [loadSide]);

  async function release(id: string) {
    await releaseBlocked(id).catch(() => undefined);
    await loadSide();
  }

  const blocked = limits?.rate_limits.blocked_now ?? [];
  const locked = limits?.sign_in_locked ?? [];
  const refusals = limits?.rate_limits.by_bucket ?? [];
  const olderThan = events?.[events.length - 1]?.at;

  return (
    <SettingsFrame
      section="security"
      tiles={[
        { label: "Blocked now", value: limits ? blocked.length + locked.length : "–", hot: blocked.length + locked.length > 0, color: "var(--bad)" },
        { label: "CSP reports", value: csp?.length ?? "–", small: "distinct, blocked" },
      ]}
      aside={
        <>
          <section className="ly-pn">
            <h5 className="ly-pnh">
              <span>Rate limits</span>
              <span className="k-cap">since restart</span>
            </h5>
            {sideFailed && <ErrorNote>The limits and reports could not be read. Reload the page to try again.</ErrorNote>}
            <div className="ly-kv" style={{ fontSize: 12.5 }}>
              {refusals.map((row) => (
                <div key={row.bucket}>
                  <span>{row.bucket}</span>
                  <b>{row.refusals} refused</b>
                </div>
              ))}
              {limits && refusals.length === 0 && (
                <div>
                  <span>Nothing refused</span>
                  <b>0</b>
                </div>
              )}
            </div>
            <div className="k-lab" style={{ marginTop: 10 }}>Blocked now</div>
            {blocked.map((row) => (
              <div className="sec-row" key={row.id}>
                <div>
                  <b>{row.id.slice(0, row.id.indexOf("-") + 5)}…</b>
                  <small>{row.refusals} refusals · free in {waitLabel(row.retry_after_seconds)}</small>
                </div>
                <button className="set-btn" type="button" onClick={() => void release(row.id)}>Release</button>
              </div>
            ))}
            {limits && blocked.length === 0 && <span className="k-help">No one is blocked.</span>}
            <div className="k-lab" style={{ marginTop: 10 }}>Sign-in locked</div>
            {locked.map((row) => (
              <div className="sec-row" key={row.id}>
                <div>
                  <b>{row.id.slice(0, row.id.indexOf("-") + 5)}…</b>
                  <small>free in {waitLabel(row.retry_after_seconds)}</small>
                </div>
                <button className="set-btn" type="button" onClick={() => void release(row.id)}>Release</button>
              </div>
            ))}
            {limits && locked.length === 0 && <span className="k-help">The sign-in form is open.</span>}
          </section>
          <section className="ly-pn">
            <h5 className="ly-pnh">
              <span>CSP reports</span>
              <span className="k-cap">blocked</span>
            </h5>
            <div>
              {cspByDirective(csp ?? []).map((group) => (
                <Disclosure key={group.directive} title={<code>{group.directive}</code>} note={group.count.toLocaleString()}>
                  <CspRows rows={group.rows} />
                </Disclosure>
              ))}
            </div>
            {csp?.length === 0 && <span className="k-help">No violations reported.</span>}
          </section>
        </>
      }
    >
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Audit log</span>
          <span className="k-pill">append-only</span>
        </h5>
        <div className="sec-filter">
          <Segmented value={filter} options={FILTERS} onChange={setFilter} label="Audit log filter" />
        </div>
        <SettingsList
          items={events}
          rowKey={(event) => event.id}
          haystack={(event) => {
            const row = describeEvent(event);
            return `${row.verb} ${row.path} ${row.who} ${event.detail.status ?? ""}`;
          }}
          noun="events"
          failed={error}
          onRetry={() => void loadLog(filter)}
          sorts={LOG_SORTS}
          empty={{ title: "Nothing recorded yet", text: "Sign-ins and every change you make are written here, once each, and cannot be edited." }}
        >
          {(event) => {
            const row = describeEvent(event);
            return (
              <div className="an-log sec-log">
                <div>
                  <span>{eventTime(event.at)}</span>
                  <span className="act">{row.verb}</span>
                  <span>{row.path}</span>
                  <span>{row.who}</span>
                  <span className={statusClass(event.detail.status)}>{event.detail.status}</span>
                </div>
              </div>
            );
          }}
        </SettingsList>
        {hasOlder && olderThan && (
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button className="set-btn" type="button" onClick={() => void loadLog(filter, olderThan)}>Older</button>
          </div>
        )}
        <span className="k-help">
          Rows cannot be edited or removed. Addresses are stored as a daily hash, never a body or query string.
        </span>
      </section>
    </SettingsFrame>
  );
}
