"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { timeAgo } from "../../../lib/admin/notifications";
import {
  UNTOUCHED_CHOICES,
  backupsRow,
  boardRows,
  fetchHealthBoard,
  itemNote,
  loudRows,
  moveFinding,
  quietRows,
  saveHealthSettings,
  suggestPrompt,
  withIgnore,
  type BackupsRow,
  type Check,
  type HealthBoard,
  type HealthItem,
  type HealthRow,
  type HealthSettings,
} from "../../../lib/admin/siteHealth";
import { openAssistant } from "../../../lib/agent/dock";
import { hasSession } from "../../../lib/auth";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import AskAiButton from "../../ai/AskAiButton";
import EmptyState from "../../ui/EmptyState";
import RefusedNote from "../../ui/RefusedNote";
import { Select } from "../../ui/Select";
import ErrorNote from "../../ui/ErrorNote";
import { RowsWaiting } from "@/components/ui/Skeleton";

/** What the owner did to one finding: ignored it, or took it off the ignore list. */
type IgnoreChange = { check: Check; slug: string; ignore: boolean };

/** Series are managed on their own page; every other page opens in the editor. */
const hrefOf = (check: Check, item: HealthItem) => (check === "series_gap" ? "/admin/series" : `/admin/edit/${encodeURIComponent(item.slug)}`);

const THRESHOLD_OPTIONS = UNTOUCHED_CHOICES.map((months) => ({ value: String(months), label: months === 12 ? "12 months" : `${months} months` }));

/**
 * The site health board (board 33, M354): one list of what needs care, each row with its fix button, and ✦ Suggest handing a
 * batch to the assistant, whose proposals come back as the Inbox deck (M279). Ignoring a finding answers at once and stays
 * ignored (M358, M389); "No backlinks" is hidden until asked for, because a good post can stand alone.
 */
export default function SiteHealthBoard() {
  const router = useRouter();
  const [board, setBoard] = useState<HealthBoard | null>(null);
  const [problem, setProblem] = useState("");
  // The Library's Site health panel links to the row it counts.
  const asked = useSearchParams().get("open");
  const [open, setOpen] = useState<string | null>(asked);
  const [showQuiet, setShowQuiet] = useState(false);
  const [showIgnored, setShowIgnored] = useState(false);
  const [savingThreshold, setSavingThreshold] = useState(false);
  // The settings the server will be sent: updated synchronously so two quick ignores never overwrite each other.
  const settings = useRef<HealthSettings | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await fetchHealthBoard();
      settings.current = next.settings;
      setBoard(next);
      setProblem("");
    } catch (error) {
      setProblem(failureReason(error, "Couldn't load the site health board. Try again."));
    }
  }, []);

  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    void load();
  }, [load, router]);

  const apply = (change: IgnoreChange, ignore: boolean) => {
    if (!settings.current) return;
    settings.current = withIgnore(settings.current, change.check, change.slug, ignore);
    const next = settings.current;
    setBoard((current) => (current ? { ...current, settings: next, findings: moveFinding(current.findings, change.check, change.slug, ignore) } : current));
  };

  const ignores = useOptimisticAction<IgnoreChange>({
    // One key for the whole list: saves go out in order, each carrying every earlier change.
    keyOf: () => "ignores",
    apply: (change) => apply(change, change.ignore),
    send: async () => {
      if (settings.current) await saveHealthSettings(settings.current);
    },
    rollback: (change) => apply(change, !change.ignore),
    reasonOf: (error) => failureReason(error, "") || null,
  });

  const changeThreshold = async (value: string) => {
    if (!settings.current) return;
    setSavingThreshold(true);
    try {
      await saveHealthSettings({ ...settings.current, untouched_months: Number(value) });
      await load();
    } catch (error) {
      setProblem(failureReason(error, "Couldn't change the threshold."));
    } finally {
      setSavingThreshold(false);
    }
  };

  const rows = board ? boardRows(board.findings, board.settings) : [];
  const loud = loudRows(rows);
  const quiet = quietRows(rows);
  const shown = showQuiet ? [...loud, ...quiet] : loud;
  const backups = board ? backupsRow(board.backups) : null;
  const backupsAreQuiet = backups?.severity === "info";
  const shownBackups = backups && (showQuiet || !backupsAreQuiet) ? backups : null;
  const quietCount = quiet.length + (backupsAreQuiet ? 1 : 0);
  const ignored = board ? board.findings.flatMap((finding) => finding.ignored.map((item) => ({ check: finding.check, item }))) : [];
  const refusal = ignores.refusalOf("ignores");

  return (
    <div className="ly-page set-page sh-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin">Library</Link>
            <i>/</i>
            <span>Site health</span>
          </div>
          <h1 className="ly-h1">
            What needs care, <em className="rgb">in one list.</em>
          </h1>
        </div>
        <span style={{ flex: 1 }} />
        {shown.length > 0 && (
          <AskAiButton feature="agent" onAsk={() => openAssistant({ prompt: suggestPrompt(shown) })}>
            Suggest fixes
          </AskAiButton>
        )}
      </div>

      {problem && <ErrorNote>{problem}</ErrorNote>}
      {refusal && <RefusedNote reason={refusal.reason} onRetry={() => void ignores.retry("ignores")} />}

      <div className="sh-set">
        <span className="k-lab" id="sh-untouched-label">
          Untouched after
        </span>
        <div className="sh-set-pick">
          <Select
            ariaLabel="Untouched after"
            value={String(board?.settings.untouched_months ?? 12)}
            options={THRESHOLD_OPTIONS}
            disabled={!board || savingThreshold}
            onChange={(value) => void changeThreshold(value)}
          />
        </div>
      </div>

      {!board && !problem && <RowsWaiting of="the site’s checks" count={4} height={56} />}
      {board && shown.length === 0 && !shownBackups && (
        <EmptyState
          title="Nothing needs care"
          query="problems"
          text={
            board.links_checked_at
              ? `Every check came back clear. Links were last checked ${timeAgo(board.links_checked_at, new Date())}.`
              : "Every check came back clear. Links are checked in the background a minute after the server starts, so broken ones may not show yet."
          }
        />
      )}

      <div className="sh-rows" data-tile="site-health-rows">
        {shownBackups?.severity === "error" && <BackupsRowView row={shownBackups} />}
        {shown.map((row) => (
          <HealthRowView key={row.check} row={row} open={open === row.check} onToggle={() => setOpen(open === row.check ? null : row.check)} onIgnore={(item) => void ignores.run({ check: row.check, slug: item.slug, ignore: true })} />
        ))}
        {shownBackups && shownBackups.severity !== "error" && <BackupsRowView row={shownBackups} />}
      </div>

      <div className="sh-foot">
        {quietCount > 0 && (
          <button type="button" className="k-btn xs ghost" aria-pressed={showQuiet} onClick={() => setShowQuiet(!showQuiet)}>
            {showQuiet ? "Hide suggestions" : `Show suggestions (${quietCount})`}
          </button>
        )}
        {ignored.length > 0 && (
          <button type="button" className="k-btn xs ghost" aria-pressed={showIgnored} onClick={() => setShowIgnored(!showIgnored)}>
            {showIgnored ? "Hide ignored" : `Ignored (${ignored.length})`}
          </button>
        )}
      </div>

      {showIgnored && ignored.length > 0 && (
        <ul className="sh-items sh-ignored">
          {ignored.map(({ check, item }) => (
            <li key={`${check}:${item.slug}`}>
              <span className="sh-what">
                <b>{item.title}</b>
                <span className="meta">{checkWord(check)}</span>
              </span>
              <button type="button" className="k-btn xs ghost" onClick={() => void ignores.run({ check, slug: item.slug, ignore: false })}>
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const CHECK_WORD: Record<Check, string> = {
  broken_links: "Broken links",
  unreachable_links: "Did not answer",
  old_versions: "Old crate version",
  missing_alt: "Missing alt text",
  not_in_search: "Missing from search",
  series_gap: "Series gap",
  untouched: "Untouched",
  no_cover: "No cover",
  no_backlinks: "No backlinks",
};
const checkWord = (check: Check) => CHECK_WORD[check];

function BackupsRowView({ row }: { row: BackupsRow }) {
  return (
    <div className="sh-row-wrap" data-severity={row.severity}>
      <div className="sh-row">
        <span className="sh-what">
          {row.title}
          <span className="sh-meta">{row.reason}</span>
        </span>
        <Link className="k-btn xs" href="/admin/settings/backup">
          Open
        </Link>
      </div>
    </div>
  );
}

function HealthRowView({ row, open, onToggle, onIgnore }: { row: HealthRow; open: boolean; onToggle: () => void; onIgnore: (item: HealthItem) => void }) {
  const only = row.items.length === 1 ? row.items[0] : null;
  const listId = `sh-list-${row.check}`;
  return (
    <div className="sh-row-wrap" data-severity={row.severity}>
      <div className="sh-row">
        <button type="button" className="sh-row-t" aria-expanded={open} aria-controls={listId} onClick={onToggle}>
          {row.title}
        </button>
        <span className="sh-meta">{row.meta}</span>
        {row.suggests ? (
          <AskAiButton feature="agent" onAsk={() => openAssistant({ prompt: suggestPrompt([row]) })}>
            {row.action}
          </AskAiButton>
        ) : only ? (
          <Link className="k-btn xs" href={hrefOf(row.check, only)}>
            {row.action}
          </Link>
        ) : (
          <button type="button" className="k-btn xs" aria-expanded={open} aria-controls={listId} onClick={onToggle}>
            {row.action}
          </button>
        )}
      </div>
      {open && (
        <ul className="sh-items" id={listId}>
          {row.items.map((item) => (
            <li key={item.slug}>
              <span className="sh-what">
                <Link href={hrefOf(row.check, item)}>{item.title}</Link>
                <span className="meta">{itemNote(row.check, item)}</span>
                {item.details?.map((detail) => (
                  <span key={detail.url ?? detail.text} className="meta">
                    {detail.url && (
                      <a href={detail.url} target="_blank" rel="noreferrer noopener">
                        {detail.url}
                      </a>
                    )}{" "}
                    {detail.text}
                  </span>
                ))}
                {item.link_from && item.link_from.length > 0 && (
                  <span className="meta">
                    Could link from{" "}
                    {item.link_from.map((from, index) => (
                      <span key={from.slug}>
                        {index > 0 && ", "}
                        <Link href={hrefOf("no_backlinks", from)}>{from.title}</Link>
                      </span>
                    ))}
                  </span>
                )}
              </span>
              <button type="button" className="k-btn xs ghost" onClick={() => onIgnore(item)}>
                Ignore
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
