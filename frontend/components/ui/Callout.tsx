import type { ReactNode } from "react";

/**
 * A note that sits in the page and asks to be read (board 27, M232): something is not set up or not answering, with
 * what to do about it. The tone says how much it matters: `accent` informs, `warn` needs the owner.
 */
export default function Callout({ title, tone = "accent", children }: { title: string; tone?: "accent" | "warn"; children: ReactNode }) {
  return (
    <div className="k-callout" data-tone={tone} role="note">
      <b>{title}</b>
      {children}
    </div>
  );
}
