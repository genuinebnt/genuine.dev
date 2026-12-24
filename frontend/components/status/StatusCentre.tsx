import type { CSSProperties, ReactNode } from "react";
import type { Fault } from "../../lib/festival/sign";

type Props = {
  /** What went wrong, where the card is about that: then it has a theme's scene along its foot like the error pages. */
  fault?: Fault;
  tone: string;
  icon?: ReactNode;
  title: ReactNode;
  children: ReactNode;
};

/** A centred state card (docs/redesign States board): an icon, a headline, a line, then actions. */
export function StatusCentre({ fault, tone, icon, title, children }: Props) {
  return (
    <div className="st-page">
      <section className="st-frame st-centre" data-lost={fault} style={{ "--c": tone } as CSSProperties}>
        <div className="st-stack">
          {icon}
          <h1>{title}</h1>
          {children}
        </div>
      </section>
    </div>
  );
}

const ICONS = {
  mail: <path d="m3.5 6.5 8.5 7 8.5-7M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z" />,
  tick: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
};

/** The tinted square the States board puts above a headline. `draw` animates the stroke in. */
export function StatusIcon({ glyph, draw }: { glyph: keyof typeof ICONS; draw?: boolean }) {
  return (
    <span className={draw ? "st-icon draw" : "st-icon"}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={glyph === "tick" ? 2 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {ICONS[glyph]}
      </svg>
    </span>
  );
}
