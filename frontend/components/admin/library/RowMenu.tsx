"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AdminItem } from "../../../lib/admin/types";
import { publicDocPath } from "../../../lib/cmsPages";
import type { DocStatus } from "../../../lib/lifecycle";
import SchedulePrompt from "./SchedulePrompt";

/** A row's "⋯": the lifecycle moves its state allows, then open, duplicate and delete. */
export default function RowMenu({
  row,
  onLifecycle,
  onDelete,
  onDuplicate,
}: {
  row: AdminItem;
  onLifecycle: (next: DocStatus, at?: string | null) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}) {
  const [open, setOpen] = useState<"menu" | "schedule" | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const live = publicDocPath(row);
  const pick = (run: () => void) => () => {
    setOpen(null);
    run();
  };

  return (
    <div ref={ref} style={{ display: "contents" }}>
      <button
        type="button"
        className="lb-more"
        aria-label={`More for ${row.title}`}
        aria-expanded={open === "menu"}
        onClick={() => setOpen(open ? null : "menu")}
      >
        ⋯
      </button>
      {open === "menu" && (
        <div ref={leaveMotion} className="lb-menu" role="menu" onKeyDown={(e) => e.key === "Escape" && setOpen(null)}>
          <Link role="menuitem" href={`/admin/edit/${row.slug}`}>Open in editor</Link>
          {live && (
            <a role="menuitem" href={live} target="_blank" rel="noreferrer">
              {row.status === "published" ? "View live" : "Preview"}
            </a>
          )}
          {row.status !== "published" && (
            <button role="menuitem" type="button" onClick={pick(() => onLifecycle("published"))}>
              Publish now
            </button>
          )}
          {row.status !== "published" && (
            <button role="menuitem" type="button" onClick={() => setOpen("schedule")}>
              {row.status === "scheduled" ? "Reschedule" : "Schedule"}
            </button>
          )}
          {row.status !== "draft" && (
            <button role="menuitem" type="button" onClick={pick(() => onLifecycle("draft"))}>
              {row.status === "scheduled" ? "Unschedule" : "Move to draft"}
            </button>
          )}
          <button role="menuitem" type="button" onClick={pick(onDuplicate)}>
            Duplicate
          </button>
          <button role="menuitem" type="button" className="bad" onClick={pick(onDelete)}>
            Delete
          </button>
        </div>
      )}
      {open === "schedule" && (
        <SchedulePrompt
          label={row.title}
          initial={row.scheduled_at}
          onCancel={() => setOpen(null)}
          onSchedule={(at) => {
            setOpen(null);
            onLifecycle("scheduled", at);
          }}
        />
      )}
    </div>
  );
}
