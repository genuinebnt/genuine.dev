import type { CSSProperties } from "react";
import { Tip } from "./Tip";

export type SeenState = "new" | "started" | "read" | "updated" | "none";

const WORDS: Record<SeenState, string> = {
  new: "New",
  started: "Started",
  read: "Read",
  updated: "Updated since you read it",
  none: "Not read",
};

/**
 * The one seen mark (board 42, M452): a 14 px glyph that says what the reader has done with a post.
 * New is a ringed dot, Started a half-filled circle, Read a ticked circle, Updated a ringed dot in the
 * update colour. The word is on hover and in the accessible name.
 */
export default function SeenGlyph({ state, color }: { state: SeenState; color?: string }) {
  return (
    <Tip label={WORDS[state]}>
      <span className={`seen-g ${state}`} role="img" style={color ? ({ "--c": color } as CSSProperties) : undefined} />
    </Tip>
  );
}
