/**
 * What the server found when it checked a claim against the page it cites (`POST /admin/claims/verify`), in the words
 * the claims card and the Checks tab use. The rule that governs every word here: nothing reads "supported" unless the
 * page's own sentence is shown beside it.
 */

export type Verdict = "supported" | "unsupported" | "contradicted" | "unverifiable";

export type VerdictReason =
  | { why: "no_source" | "figure_on_page" | "figure_differs" | "not_on_page" | "quote_on_page" | "quote_differs" | "needs_reader" | "reader_quoted" | "reader_quote_not_on_page" }
  | { why: "page_unreadable"; detail: string };

export type ClaimVerdict = {
  claim: string;
  verdict: Verdict;
  reason: VerdictReason;
  /** The page's own sentence. Always present for supported and contradicted. */
  excerpt: string | null;
  source: string | null;
  by: "rules" | "verifier";
};

/** The chip on a claim's row. */
export const VERDICT_CHIP: Record<Verdict, { label: string; tone: string }> = {
  supported: { label: "supported", tone: "var(--grn)" },
  contradicted: { label: "differs", tone: "var(--bad)" },
  unsupported: { label: "not on the page", tone: "var(--warn)" },
  unverifiable: { label: "could not read it", tone: "var(--dim)" },
};

/** The chip for a claim that cites nothing, so there was nothing to read. */
export const NO_SOURCE_CHIP = { label: "no source", tone: "var(--warn)" };

/** The line under a claim: where its verdict came from, with the page's words when there are any. */
export function verdictLine(result: ClaimVerdict): string {
  const host = result.source ? hostOf(result.source) : "";
  switch (result.reason.why) {
    case "no_source":
      return "cites nothing, so there is nothing to read";
    case "page_unreadable":
      return `${host ? `${host}: ` : ""}${result.reason.detail}`;
    case "needs_reader":
      return result.excerpt ? `needs your judgement · the nearest sentence on ${host || "the page"}: “${result.excerpt}”` : "needs your judgement";
    case "reader_quote_not_on_page":
      return "the checker's quote is not on the page, so nothing is claimed";
    case "not_on_page":
      return result.excerpt ? `${host || "the page"} does not say it · nearest: “${result.excerpt}”` : `${host || "the page"} does not say it`;
    case "quote_differs":
      return `the words differ · the page says: “${result.excerpt ?? ""}”`;
    default:
      return `${host || "the page"} says: “${result.excerpt ?? ""}”`;
  }
}

export function hostOf(address: string): string {
  if (address.startsWith("[[")) return "your post";
  try {
    return new URL(address, "https://site.invalid").host.replace(/^www\./, "").replace(/^site\.invalid$/, "your post");
  } catch {
    return "";
  }
}

/** A verdict that deserves a note in Checks: the page says otherwise, or a cited page does not say it. */
export function needsNote(result: ClaimVerdict): boolean {
  return result.verdict === "contradicted" || (result.verdict === "unsupported" && result.reason.why !== "no_source");
}

/** Worst first, the order the card lists the checked claims in. */
export const VERDICT_RANK: Record<Verdict, number> = { contradicted: 0, unsupported: 1, unverifiable: 2, supported: 3 };
