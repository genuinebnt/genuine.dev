import type { CSSProperties, ReactNode } from "react";
import type { Fault } from "../../lib/festival/sign";
import { HeaderPlace } from "../header/HeaderPlace";

type Props = {
  /** What a theme shows in its scene along the foot of the card. */
  fault: Fault;
  /** CSS colour naming the kind of state: the glow, the dot and the code's caption. */
  tone: string;
  /** What the page is, in the eyebrow and as the last step of the header's crumb. */
  eyebrow: string;
  /** A pulsing dot, for states that are still changing (rate limits, maintenance). */
  live?: boolean;
  title: string;
  lede?: ReactNode;
  /** The big mark on the right: "404", or a glyph. */
  code: string;
  codeCaption: string;
  /** Between the lede and the buttons: suggestions, a terminal line. */
  children?: ReactNode;
  actions?: ReactNode;
  reference?: string;
};

/** The error pages' frame (docs/redesign Errors board): words on the left, the code on the right. */
export function StatusFrame({ fault, tone, eyebrow, live, title, lede, code, codeCaption, children, actions, reference }: Props) {
  return (
    <div className="st-page">
      <HeaderPlace here={eyebrow} />
      <section className="st-frame" data-lost={fault} style={{ "--c": tone } as CSSProperties}>
        <div>
          <div className="k-eyebrow">
            <span className={live ? "dot ping" : "dot"} />
            {eyebrow}
          </div>
          <h1>{title}</h1>
          {lede && <p>{lede}</p>}
          {children}
          {actions && <div className="st-acts">{actions}</div>}
          {reference && <div className="st-ref">{reference}</div>}
        </div>
        <div className="st-code rgb" aria-hidden="true">
          {code}
          <small>{codeCaption}</small>
        </div>
      </section>
    </div>
  );
}
