import type { CSSProperties, ReactNode } from "react";
import { ExtrasHead } from "./ExtrasHead";

/**
 * The frame the glossary, guestbook, short notes and changelog share (docs/redesign board 53): a title with one large
 * number beside it, then the page. The header has the way to the others (on a phone, Explore's "Also here"). `colour` is the page's own.
 */
export function ExtrasPage({
  eyebrow,
  title,
  lede,
  aside,
  colour,
  children,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  aside: ReactNode;
  colour: string;
  children: ReactNode;
}) {
  return (
    <div className="ly-page">
      <div className="xt" style={{ "--c": colour } as CSSProperties}>
        <ExtrasHead eyebrow={eyebrow} title={title} lede={lede} aside={aside} />
        {children}
      </div>
    </div>
  );
}
