import type { BoxTone, SeriesOutcome } from "../../lib/series";

// The board's `.bx` variants.
const BOX_CLASS: Record<BoxTone, string> = {
  plain: "bx",
  outline: "bx a",
  filled: "bx f",
  violet: "bx v",
  green: "bx g",
  bad: "bx b",
  dashed: "bx d",
};

// The board gives each card its own accent, in this order.
const ACCENTS = ["var(--acc)", "var(--vio)", "var(--grn)"];

/** "What you'll be able to do": one card per outcome the author wrote for the series, each with its small diagram. */
export function SeriesOutcomes({ outcomes }: { outcomes: SeriesOutcome[] }) {
  if (outcomes.length === 0) return null;
  return (
    <>
      <div className="k-sech">
        <span className="t">What you&rsquo;ll be able to do</span>
        <span className="rule" />
      </div>
      <div className="k-g3 k-stag">
        {outcomes.map((outcome, i) => (
          <div className="k-card" key={`${outcome.label}-${i}`} style={{ padding: 22, "--i": i } as React.CSSProperties}>
            <div className="top">
              <span className="ttl">{outcome.label}</span>
              <span className="tag" style={{ color: ACCENTS[i % ACCENTS.length] }}>
                PART {outcome.part}
              </span>
            </div>
            <div className="dia">
              <div className="row">
                {outcome.diagram.map((token, j) =>
                  token.kind === "arrow" ? (
                    <span className="ar" key={j}>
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
            <p className="body">{outcome.text}</p>
          </div>
        ))}
      </div>
    </>
  );
}
