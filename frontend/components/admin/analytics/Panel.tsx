import type { ReactNode } from "react";

/** A titled panel of the figures pages, with a small note at the end of its title or a control of its own there. */
export default function Panel({ title, note, aside, className, id, children }: { title: string; note?: ReactNode; aside?: ReactNode; className?: string; id?: string; children: ReactNode }) {
  return (
    <section className={className ? `ly-pn ${className}` : "ly-pn"} id={id}>
      <h5 className="ly-pnh">
        <span>{title}</span>
        {note !== undefined && <span className="ax-note">{note}</span>}
        {aside}
      </h5>
      {children}
    </section>
  );
}
