import type { CSSProperties, ReactNode } from "react";

/** The top of one of a phone's pages (Refresh board 55): its name, large, a line under it, and what stands at the end of the row. */
export function PageHead({ children, note, aside }: { children: ReactNode; note?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="pa-head">
      <div>
        <h1>{children}</h1>
        {note}
      </div>
      {aside}
    </div>
  );
}

/** How much of what a page lists has been read, as a ring. */
export function ReadRing({ read, of, color }: { read: number; of: number; color?: string }) {
  const share = of === 0 ? 0 : read / of;
  return (
    <span className="pa-ring" role="img" aria-label={`${read} of ${of} read`} style={{ "--p": share, ...(color ? { "--s": color } : {}) } as CSSProperties}>
      <svg viewBox="0 0 62 62" aria-hidden="true">
        <circle cx="31" cy="31" r="27" />
        {share > 0 && <circle cx="31" cy="31" r="27" pathLength={1} />}
      </svg>
      <span aria-hidden="true">{Math.round(share * 100)}%</span>
    </span>
  );
}

/** The heading of a part of a page, with a rule to the edge and, at its end, a word more or the way to all of it. */
export function PartHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="pa-part">
      <h2>{children}</h2>
      <i aria-hidden="true" />
      {aside}
    </div>
  );
}
