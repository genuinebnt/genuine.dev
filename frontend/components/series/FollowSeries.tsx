"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { checkInboxPath, followSeries, slowDownPath, subscribeProblem } from "../../lib/newsletter";
import { usePhone } from "../../lib/phone";
import type { SeriesRecord } from "../../lib/series";
import Sheet from "../ui/Sheet";

/**
 * A follow button that asks for an email in a small panel under itself. New addresses go through the
 * newsletter's double opt-in (the "check your inbox" page); an address already confirmed follows at once.
 */
export function FollowSeries({
  series,
  label,
  size,
}: {
  series: SeriesRecord;
  label: string;
  size?: "xs";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [following, setFollowing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // A phone asks in a sheet: a panel hanging off the button would be cut by the card it sits in.
  const phone = usePhone();

  useEffect(() => {
    if (!open || phone) return;
    const closeOutside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, phone]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email"));
    setSending(true);
    const result = await followSeries(email, series.slug, String(data.get("website") ?? ""));
    setSending(false);
    if (result.kind === "check_email") {
      router.push(checkInboxPath(email));
    } else if (result.kind === "rate_limited") {
      router.push(slowDownPath(result.retryAfter));
    } else if (result.kind === "following") {
      setFollowing(true);
      setOpen(false);
    } else {
      setProblem(subscribeProblem(result));
    }
  }

  const form = (
    <>
      <p>An email when each new part of {series.name} is published. Nothing else.</p>
      <form onSubmit={onSubmit}>
        <input {...fieldProps("honeypot")} className="hp-field" name="website" type="text" tabIndex={-1} aria-hidden />
        <input {...fieldProps("email")} className="rail-in" aria-label="Email" name="email" type="email" placeholder="you@company.com" required autoFocus />
        <button className="k-btn go" type="submit" disabled={sending}>
          Follow
        </button>
      </form>
      {problem && (
        <p className="sr-follow-msg" role="status">
          {problem}
        </p>
      )}
    </>
  );

  const sizeClass = size ? ` ${size}` : "";
  if (following) {
    return (
      <button className={`k-btn${sizeClass}`} type="button" disabled>
        Following
      </button>
    );
  }
  return (
    <div className="sr-follow" ref={root}>
      <button className={`k-btn${size ? sizeClass : " lg"}`} type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label}
      </button>
      {phone ? (
        <Sheet open={open} onClose={() => setOpen(false)} title="Follow series">
          <div className="sr-follow-body">{form}</div>
        </Sheet>
      ) : (
        open && (
          <div ref={leaveMotion} className="sr-follow-pop" role="dialog" aria-label={`Follow ${series.name}`}>
            {form}
          </div>
        )
      )}
    </div>
  );
}
