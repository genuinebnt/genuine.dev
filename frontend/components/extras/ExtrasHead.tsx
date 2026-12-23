import type { ReactNode } from "react";

/** The top of an Extras page and of Follow on a desktop: a small label, the title, a line under it, and what stands at the end of the row. */
export function ExtrasHead({ eyebrow, title, lede, aside }: { eyebrow: string; title: string; lede?: string; aside?: ReactNode }) {
  return (
    <header className="xt-head">
      <div>
        <div className="k-eyebrow">
          <span className="dot" />
          {eyebrow}
        </div>
        <h1>{title}</h1>
        {lede && <p className="xt-lede">{lede}</p>}
      </div>
      {aside}
    </header>
  );
}
