import type { CSSProperties } from "react";
import { bucketPips, pipLabel, type PipState } from "../../lib/readPips";

/** One square per post on a rail card, with "2 of 5 read" beside them (board 42, M446). Colour comes from the card's `--c`. */
export default function ReadPips({ states }: { states: PipState[] }) {
  const label = pipLabel(states);
  return (
    <span className="rail-pips" role="img" aria-label={label}>
      {bucketPips(states).map((state, i) => (
        <s key={i} className={state} style={{ "--i": i } as CSSProperties} />
      ))}
      <em aria-hidden>{label}</em>
    </span>
  );
}
