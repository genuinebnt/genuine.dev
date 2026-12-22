"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useEffect, useRef, useState } from "react";
import type { AdminItem } from "../../../lib/admin/types";
import RowActions, { type RowHandlers } from "./RowActions";
import SchedulePrompt from "./SchedulePrompt";

/** A row's "⋯": the lifecycle moves its state allows, then open, duplicate and delete. */
export default function RowMenu({
  row,
  onLifecycle,
  onDelete,
  onDuplicate,
}: RowHandlers & { row: AdminItem }) {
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
          <RowActions row={row} onLifecycle={onLifecycle} onDelete={onDelete} onDuplicate={onDuplicate} onSchedule={() => setOpen("schedule")} pick={pick} />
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
