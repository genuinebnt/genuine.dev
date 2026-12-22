"use client";

import { useMemo, type CSSProperties } from "react";
import { missingOfDoc } from "../../../../lib/calendarChecks";
import { clock, minutesOf } from "../../../../lib/calendarWeek";
import type { AdminItem, EditDoc } from "../../../../lib/admin/types";
import { topicColor } from "../../../../lib/topic";
import { parseCover } from "../../../../lib/cover/schema";
import { useDefaultCover } from "../../../../lib/useDefaultCover";
import { CoverArt } from "../../../cover/CoverArt";
import { SHORT_DATE } from "./constants";

/** How long the pointer rests on a post before its preview opens. */
export const PREVIEW_DELAY_MS = 400;
const WIDTH = 280;
const GAP = 10;

export type PreviewTarget = { row: AdminItem; at: DOMRect };

/**
 * The hover preview (board 32, M333): the post's cover, when it goes out, what it still lacks and, once live,
 * its reach. It opens beside the day, never over it, and never takes the pointer.
 */
export default function HoverPreview({ target, doc, reach }: { target: PreviewTarget; doc: EditDoc | null; reach: number | null | undefined }) {
  const { row, at } = target;
  const subject = useMemo(() => ({ slug: row.slug, title: row.title, summary: doc?.summary ?? null, metadata: doc?.metadata ?? row.metadata }), [row, doc]);
  const automatic = useDefaultCover(subject);
  const cover = parseCover(subject.metadata.cover) ?? automatic;
  const when = row.status === "published" ? row.published_at : row.scheduled_at;
  const missing = doc && row.status === "scheduled" ? missingOfDoc(doc) : [];
  const topic = typeof row.metadata.topic === "string" ? row.metadata.topic : "";
  const room = typeof window === "undefined" ? 1280 : window.innerWidth;
  const left = at.right + GAP + WIDTH <= room ? at.right + GAP : Math.max(8, at.left - GAP - WIDTH);
  const top = Math.max(8, Math.min(at.top, (typeof window === "undefined" ? 800 : window.innerHeight) - 260));

  return (
    <div className="c-pv" role="tooltip" style={{ left, top, width: WIDTH, borderTopColor: topicColor(topic), "--c": topicColor(topic) } as CSSProperties}>
      <div className="c-pv-cover" aria-hidden="true">
        {cover && <CoverArt spec={cover} />}
      </div>
      <b>{row.title}</b>
      {when && (
        <span className="c-pv-k">
          {row.status === "published" ? "Live" : "Goes out"} {SHORT_DATE.format(new Date(when))}, {clock(minutesOf(when))}
        </span>
      )}
      {row.status === "scheduled" &&
        (doc ? (
          <span className={`c-pv-k ${missing.length ? "warn" : "ok"}`}>
            {missing.length ? `⚠ Needs ${missing.map((item) => item.label.toLowerCase()).join(", ")}` : "✓ Passes the checks"}
          </span>
        ) : (
          <span className="c-pv-k">Checking…</span>
        ))}
      {row.status === "published" && (
        <span className="c-pv-k">{reach === undefined ? "Counting reads…" : reach === null ? "No reads yet" : `${reach.toLocaleString("en-GB")} reads in 30 days`}</span>
      )}
    </div>
  );
}
