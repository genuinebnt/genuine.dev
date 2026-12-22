/**
 * What `POST /admin/claims/compare` found when it put the draft's claims next to the ones in the author's other
 * published posts, in the words the card and the Checks tab use. A pair is never called a contradiction unless a judge
 * quoted the disagreeing words from both sentences; otherwise it is "possible" and the author decides.
 */

export type Comparison = {
  standing: "contradicts" | "possible";
  /** Why the two were put side by side: another figure for the same measurement, or one says the opposite. */
  difference?: "figure" | "opposite";
  /** `ExtractedClaim.id` of the draft's sentence. */
  claim: string;
  mine: string;
  post_slug: string;
  post_title: string;
  theirs: string;
  mine_quote: string | null;
  theirs_quote: string | null;
};

export type CompareReport = {
  comparisons: Comparison[];
  /** How many pairs of sentences were weighed to get there. */
  weighed: number;
  /** Whether a model judged them; false means every "possible" is untested. */
  judged: boolean;
};

export const STANDING_CHIP: Record<Comparison["standing"], { label: string; tone: string }> = {
  contradicts: { label: "disagrees", tone: "var(--bad)" },
  possible: { label: "check it", tone: "var(--warn)" },
};

const clip = (text: string, length: number) => (text.length > length ? `${text.slice(0, length)}…` : text);

/** The line under a pair: which post, and whether anyone has decided. */
export function comparisonLine(found: Comparison): string {
  if (found.standing === "contradicts") return `“${clip(found.post_title, 40)}” says something that cannot be true together with this`;
  return found.difference === "opposite"
    ? `“${clip(found.post_title, 40)}” seems to say the opposite`
    : `“${clip(found.post_title, 40)}” gives another figure for what looks like the same thing`;
}

/** The note in Checks for a draft sentence that one of the other posts may disagree with. */
export function comparisonNote(found: Comparison): { severity: "warning" | "note"; title: string; detail: string } {
  return {
    severity: found.standing === "contradicts" ? "warning" : "note",
    title: found.standing === "contradicts" ? "Another post of yours says something different" : found.difference === "opposite" ? "Another post of yours may say the opposite" : "Another post of yours gives a different figure",
    detail: `“${clip(found.mine, 60)}” · ${comparisonLine(found)}`,
  };
}

/** Disagreements first, then by the order the pairs came back in. */
export const byStanding = (a: Comparison, b: Comparison) => Number(b.standing === "contradicts") - Number(a.standing === "contradicts");
