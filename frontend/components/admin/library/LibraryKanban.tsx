"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import type { DocStatus } from "../../../lib/lifecycle";
import { BOARD_COLUMNS, formatCount, slotLabel, topicOf, type LibraryRow } from "../../../lib/library";
import { topicColor } from "../../../lib/topic";
import { useTopicLooks } from "../../../lib/useTopicLooks";
import TopicPill from "../../ui/TopicPill";
import SchedulePrompt from "./SchedulePrompt";
import ItemAssist from "../assistant/ItemAssist";
import { useChangedMark } from "../../../hooks/useSiteChanges";

/** Cards a column shows before pointing at the list; a board of fifty live posts plans nothing. */
const CARDS_PER_COLUMN = 8;

/**
 * The Library's board view: a column per lifecycle state. Dragging a card to another
 * column moves the document there; the Scheduled column asks for a time first.
 */
export default function LibraryKanban({
  rows,
  now,
  onMove,
  onShowList,
}: {
  rows: LibraryRow[];
  now: Date;
  onMove: (slug: string, next: DocStatus, at: string | null) => void;
  /** Opens the list view filtered to one state, for the cards a column leaves out. */
  onShowList: (status: DocStatus) => void;
}) {
  const changed = useChangedMark();
  const [dragging, setDragging] = useState<string | null>(null);
  const topicLooks = useTopicLooks();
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
            {column.status === "scheduled" && scheduling && (
              <SchedulePrompt
                key={scheduling.slug}
                label={scheduling.title}
                initial={null}
                onCancel={() => setScheduling(null)}
                onSchedule={(at) => {
                  onMove(scheduling.slug, "scheduled", at);
                  setScheduling(null);
                }}
              />
            )}
            {cards.slice(0, CARDS_PER_COLUMN).map((row) => {
              const topic = topicOf(row);
              return (
                <div key={row.slug} className="lb-cardx ag-host" {...changed(row.slug)}>
                  <Link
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
                      {topic && <TopicPill label={topicLooks[topic]?.label ?? topic} color={topicColor(topic)} />}
                      {row.status === "scheduled" && row.scheduled_at && <span>{slotLabel(row.scheduled_at, now)}</span>}
                      {row.status === "published" && <span>{formatCount(row.views)} views</span>}
                      {row.status === "draft" && <span>{row.reading_min} min</span>}
                    </span>
                  </Link>
                  <ItemAssist item={{ kind: "document", id: row.slug }} title={row.title} />
                </div>
              );
            })}
            {cards.length > CARDS_PER_COLUMN && (
              <button type="button" className="lb-more-cards" onClick={() => onShowList(column.status)}>
                {cards.length - CARDS_PER_COLUMN} more in the list →
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
