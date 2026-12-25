"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useLoadError } from "../../../hooks/useLoadError";
import { timeAgo } from "../../../lib/admin/notifications";
import { backupsRow, boardRows, fetchHealthBoard, healthHref, loudRows, type HealthBoard } from "../../../lib/admin/siteHealth";
import LoadError from "../LoadError";
import { RowsWaiting } from "@/components/ui/Skeleton";

const TONE = { error: "e", warning: "w", info: "i" } as const;

/** What needs care, as a short count: each row opens its list on the site health board, where the fixing happens. */
export default function SiteHealthCard() {
  const [board, setBoard] = useState<HealthBoard | null>(null);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(() => {
    fetchHealthBoard().then(
      (found) => {
        loaded();
        setBoard(found);
      },
      failed,
    );
  }, [failed, loaded]);
  useEffect(load, [load]);

  const rows = board ? loudRows(boardRows(board.findings, board.settings)) : [];
  const backups = board ? backupsRow(board.backups) : null;
  const loudBackups = backups && backups.severity !== "info" ? backups : null;

  return (
    <section id="content-health">
      <div className="k-eyebrow" style={{ "--c": "var(--warn)" } as CSSProperties}>
        <span className="dot" />
        Site health
      </div>
      <h3>What needs care.</h3>
      <Link className="at-inline" href={healthHref()}>
        Open the site health board →
      </Link>
      {!board && !loadError && <RowsWaiting of="the site’s checks" height={24} />}
      {!board && loadError && <LoadError title="The site health list could not be loaded" reason={loadError} onRetry={load} />}
      {board && (
        <>
          <div className="at-health">
            {loudBackups && (
              <Link className={`k-diag ${TONE[loudBackups.severity]}`} href="/admin/settings/backup">
                <i />
                <span>
                  <b>{loudBackups.title}</b>
                  {loudBackups.reason}
                </span>
                <em>open</em>
              </Link>
            )}
            {rows.map((row) => (
              <Link key={row.check} className={`k-diag ${TONE[row.severity]}`} href={healthHref(row.check)}>
                <i />
                <span>
                  <b>{row.title}</b>
                  {row.meta}
                </span>
                <em>open</em>
              </Link>
            ))}
            {rows.length === 0 && !loudBackups && <p className="k-cap">Nothing needs care.</p>}
          </div>
          <p className="k-cap">
            {board.links_checked_at
              ? `Links and crate versions checked ${timeAgo(board.links_checked_at, new Date())}; rechecked daily.`
              : "Links and crate versions are checked in the background a minute after the server starts."}
          </p>
        </>
      )}
    </section>
  );
}
