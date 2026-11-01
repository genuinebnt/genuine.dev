"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import type { AdminItem } from "../../../lib/admin/types";
import { CALENDAR_HREF, countdown, slotLabel, upNext } from "../../../lib/library";

/** The right column: what goes out next, linking to the Calendar. */
export default function LibraryAside({ rows, now }: { rows: AdminItem[]; now: Date }) {
  const queue = upNext(rows).slice(0, 3);
  return (
    <aside className="k-ly-rp">
      <section className="k-pn">
        <h5 className="k-pnh">
          <span>Up next</span>
          <Link href={CALENDAR_HREF}>calendar</Link>
        </h5>
        {queue.length === 0 ? (
          <p>Nothing scheduled. Pick a draft and choose a time from its ⋯ menu, or drag it onto a day in the calendar.</p>
        ) : (
          <ol className="k-path" style={{ "--c": "var(--vio)" } as CSSProperties}>
            {queue.map((row, i) => (
              <li key={row.slug}>
                <Link className={`k-step${i === 0 ? " cur" : ""}`} href={`/admin/edit/${row.slug}`}>
                  <i />
                  <div>
                    <b>{row.title}</b>
                    <span>{row.scheduled_at ? slotLabel(row.scheduled_at, now) : ""}</span>
                  </div>
                  {i === 0 && row.scheduled_at && <em>{countdown(row.scheduled_at, now)}</em>}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </aside>
  );
}
