import Link from "next/link";
import type { CSSProperties } from "react";
import { postPath } from "../../lib/cmsPages";
import type { BoxTone, SeriesOutcome, SeriesPart } from "../../lib/series";

// The board's `.bx` variants.
const BOX_CLASS: Record<BoxTone, string> = {
  plain: "oc-bx",
  outline: "oc-bx a",
  filled: "oc-bx f",
  violet: "oc-bx v",
  green: "oc-bx g",
  bad: "oc-bx b",
  dashed: "oc-bx d",
};

// The board gives each card its own accent, in this order.
const ACCENTS = ["var(--acc)", "var(--vio)", "var(--grn)"];

/**
 * "What you'll be able to do": one card per outcome the author wrote for the series (board 42, M464): the title,
 * a button to the part it comes from, the diagram on a tinted stage, and the line. `parts` makes the button a link
 * to the published part; without them (the Library preview of a series not saved yet) it is only a label.
 */
export function SeriesOutcomes({ outcomes, parts = [] }: { outcomes: SeriesOutcome[]; parts?: SeriesPart[] }) {
  if (outcomes.length === 0) return null;
  return (
    <>
      <div className="k-sech">
        <span className="t">What you&rsquo;ll be able to do</span>
        <span className="rule" />
      </div>
      <div className="k-g3 k-stag">
        {outcomes.map((outcome, i) => {
          const part = parts.find((candidate) => candidate.part === outcome.part && candidate.status === "published");
          const label = `Part ${outcome.part}`;
          return (
            <div className="sr-oc" key={`${outcome.label}-${i}`} style={{ "--c": ACCENTS[i % ACCENTS.length], "--i": i } as CSSProperties}>
              <div className="oc-hd">
                <span className="oc-tt">{outcome.label}</span>
                {part ? (
                  <Link className="oc-pt" href={postPath(part.slug)} aria-label={`${label}: ${part.title}`}>
                    {label}
                  </Link>
                ) : (
                  <span className="oc-pt">{label}</span>
                )}
              </div>
              <div className="oc-st">
                <div className="oc-row">
                  {outcome.diagram.map((token, j) =>
                    token.kind === "arrow" ? (
                      <span className="oc-ar" key={j}>
                        {token.glyph}
                      </span>
                    ) : (
                      <span className={BOX_CLASS[token.tone]} key={j}>
                        {token.text}
                      </span>
                    ),
                  )}
                </div>
              </div>
              <p>{outcome.text}</p>
            </div>
          );
        })}
      </div>
    </>
  );
}
