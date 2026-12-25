"use client";

import { useMemo, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { missingOfDoc } from "../../../../lib/calendarChecks";
import { clock, minutesOf } from "../../../../lib/calendarWeek";
import type { AdminItem, EditDoc } from "../../../../lib/admin/types";
import { topicColor } from "../../../../lib/topic";
import { parseCover } from "../../../../lib/cover/schema";
import { useDefaultCover } from "../../../../lib/useDefaultCover";
import { CoverArt } from "../../../cover/CoverArt";
import { useBeside } from "../../../../hooks/useBeside";
import { placeAside } from "../../../../lib/placement";
import { SHORT_DATE } from "./constants";
import { RowsWaiting } from "@/components/ui/Skeleton";

/** How long the pointer rests on a post before its preview opens. */
export const PREVIEW_DELAY_MS = 400;

export type PreviewTarget = { row: AdminItem; at: Element };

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
  const cardRef = useRef<HTMLDivElement>(null);
  const { floating } = useBeside({
    cardRef,
    shown: target,
    anchor: () => at,
    put: (day, card, room) => placeAside(day.getBoundingClientRect(), card, room),
  });

  return createPortal(
    <div ref={cardRef} className="c-pv" role="tooltip" {...floating} style={{ ...floating.style, borderTopColor: topicColor(topic), "--c": topicColor(topic) } as CSSProperties}>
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
          <RowsWaiting of="its checks" count={2} height={10} />
        ))}
      {row.status === "published" && (
        <span className="c-pv-k">{reach === undefined ? "Counting reads…" : reach === null ? "No reads yet" : `${reach.toLocaleString("en-GB")} reads in 30 days`}</span>
      )}
    </div>,
    document.body,
  );
}
