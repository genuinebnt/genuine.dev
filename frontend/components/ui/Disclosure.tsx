import type { ReactNode } from "react";

/**
 * One row of a long list that opens in place: a title, a few words about what is inside, and its content under it. `end` is a control
 * that works without opening the row (a switch), so it stands beside the summary, not in it. It is a `<details>`, so find-in-page and
 * an address that points inside open it.
 */
export default function Disclosure({ title, note, end, startsOpen = false, children }: { title: ReactNode; note?: ReactNode; end?: ReactNode; startsOpen?: boolean; children: ReactNode }) {
  return (
    <div className="k-disc" data-end={end ? "" : undefined}>
      <details open={startsOpen}>
        <summary>
          <b>{title}</b>
          {note && <span>{note}</span>}
        </summary>
        <div className="k-disc-b">{children}</div>
      </details>
      {end && <div className="k-disc-end">{end}</div>}
    </div>
  );
}
