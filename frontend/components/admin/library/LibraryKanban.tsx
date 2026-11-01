"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import type { DocStatus } from "../../../lib/lifecycle";
import { BOARD_COLUMNS, formatCount, slotLabel, topicOf, type LibraryRow } from "../../../lib/library";
import { topicColor } from "../../../lib/topic";
import SchedulePrompt from "./SchedulePrompt";

/**
 * The Library's board view: a column per lifecycle state. Dragging a card to another
 * column moves the document there; the Scheduled column asks for a time first.
 */
export default function LibraryKanban({
  rows,
  now,
  onMove,
}: {
  rows: LibraryRow[];
  now: Date;
  onMove: (slug: string, next: DocStatus, at: string | null) => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<DocStatus | null>(null);
  const [scheduling, setScheduling] = useState<LibraryRow | null>(null);

  function drop(status: DocStatus) {
    const row = rows.find((r) => r.slug === dragging);
    setDragging(null);
    setOver(null);
    if (!row || row.status === status) return;
    if (status === "scheduled") setScheduling(row);
    else onMove(row.slug, status, null);
  }

  return (
    <div className="lb-cols lb-row">
      {BOARD_COLUMNS.map((column) => {
        const cards = rows.filter((r) => r.status === column.status);
        return (
          <div
            key={column.status}
            className={`lb-col${over === column.status ? " over" : ""}`}
            style={{ "--c": column.color } as CSSProperties}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(column.status);
            }}
            onDragLeave={() => setOver((o) => (o === column.status ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              drop(column.status);
            }}
          >
            <div className="lb-colh">
              <span>{column.label}</span>
              <span>{cards.length}</span>
            </div>
            {over === column.status && dragging && <div className="lb-drop" />}
            {cards.map((row) => {
              const topic = topicOf(row);
              return (
                <Link
                  key={row.slug}
                  href={`/admin/edit/${row.slug}`}
                  className={`lb-card${dragging === row.slug ? " lift" : ""}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    setDragging(row.slug);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                >
                  <b>{row.title}</b>
                  <span className="m">
                    {topic && (
                      <span className="k-tp" style={{ "--c": topicColor(topic) } as CSSProperties}>
                        {topic}
                      </span>
                    )}
                    {row.status === "scheduled" && row.scheduled_at && <span>{slotLabel(row.scheduled_at, now)}</span>}
                    {row.status === "published" && <span>{formatCount(row.views)} views</span>}
                    {row.status === "draft" && <span>{row.reading_min} min</span>}
                  </span>
                </Link>
              );
            })}
          </div>
        );
      })}
      {scheduling && (
        <SchedulePrompt
          label={scheduling.title}
          initial={null}
          onCancel={() => setScheduling(null)}
          onSchedule={(at) => {
            onMove(scheduling.slug, "scheduled", at);
            setScheduling(null);
          }}
        />
      )}
    </div>
  );
}
