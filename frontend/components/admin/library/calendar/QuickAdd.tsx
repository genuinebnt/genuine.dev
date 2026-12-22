"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Typeahead } from "@/components/ui/Typeahead";
import type { AdminItem } from "../../../../lib/admin/types";
import { useLayer } from "../../../../hooks/useLayer";
import { usePhone } from "../../../../lib/phone";
import { parseDayKey } from "../../../../lib/publishingCalendar";
import { LONG_DATE } from "./constants";

const WIDTH = 300;
const HEIGHT = 200;

/**
 * Quick add on an empty day (board 32, M327): schedule a draft there (a typeahead of the drafts), note an idea
 * for it, or start a new post that is due that day. It opens beside the day and closes on Escape or a click elsewhere.
 */
export default function QuickAdd({
  dayKeyValue,
  at,
  drafts,
  busy,
  onSchedule,
  onIdea,
  onNewPost,
  onClose,
}: {
  dayKeyValue: string;
  at: DOMRect;
  drafts: AdminItem[];
  busy: boolean;
  onSchedule: (slug: string) => void;
  onIdea: (title: string) => void;
  onNewPost: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const boxLeave = useLeaveRef(box);
  const phone = usePhone();
  const leave = useLayer(phone, onClose);
  const [draft, setDraft] = useState("");
  const [idea, setIdea] = useState("");
  const items = useMemo(() => drafts.map((row) => ({ value: row.title, detail: `${row.reading_min} min`, keywords: [row.slug] })), [drafts]);

  useEffect(() => {
    // On a phone a focused field brings the keyboard up over half of the choices, so the box takes the focus and the owner picks one.
    (phone ? box.current : box.current?.querySelector<HTMLInputElement>("input"))?.focus();
    const close = (event: Event) => {
      const inside = event.target instanceof Node && (box.current?.contains(event.target) || (event.target instanceof Element && event.target.closest(".k-menu")));
      if (!inside) onClose();
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [onClose, phone]);

  /** The suggestion that was taken, else the one draft the typed words point at. */
  function schedule(typed: string) {
    const text = typed.trim().toLowerCase();
    const row = drafts.find((candidate) => candidate.title.toLowerCase() === text) ?? drafts.find((candidate) => candidate.title.toLowerCase().includes(text));
    if (text && row) onSchedule(row.slug);
  }

  function submitIdea(event: FormEvent) {
    event.preventDefault();
    if (idea.trim()) onIdea(idea.trim());
  }

  const date = LONG_DATE.format(parseDayKey(dayKeyValue));
  const room = typeof window === "undefined" ? 1280 : window.innerWidth;
  const left = Math.max(8, Math.min(at.left, room - WIDTH - 8));
  const height = typeof window === "undefined" ? 800 : window.innerHeight;
  // Below the day when it fits, else above it, so the day itself stays in view.
  const top = at.bottom + 6 + HEIGHT <= height ? at.bottom + 6 : Math.max(8, at.top - HEIGHT - 6);

  return (
    <div ref={boxLeave} className="c-qa" role="dialog" tabIndex={-1} aria-label={`Add to ${date}`} style={{ left, top, width: WIDTH }}>
      <span className="k-lab">{date}</span>
      <label className="k-srch" style={{ minWidth: 0 }}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <Typeahead
          value={draft}
          onChange={setDraft}
          items={items}
          onSubmit={schedule}
          placeholder="Schedule a draft…"
          aria-label={`Schedule a draft on ${date}`}
          disabled={drafts.length === 0}
        />
      </label>
      {drafts.length === 0 && <span className="c-note">No drafts to schedule yet.</span>}
      <form className="c-acts" onSubmit={submitIdea}>
        <input {...fieldProps("text")} className="k-inp c-idea-in" value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Or an idea for this day" aria-label={`New idea for ${date}`} />
        <button className="k-btn xs" type="submit" disabled={!idea.trim() || busy}>
          Add idea
        </button>
      </form>
      <button className="k-btn xs go" type="button" onClick={() => void leave().then(onNewPost)}>
        New post, due this day
      </button>
    </div>
  );
}
