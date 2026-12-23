import { adminCompareClaims, adminVerifyClaim } from "../../lib/admin/client";
import type { CompareReport } from "../../lib/editor/contradictions";
import type { ExtractedClaim } from "../../lib/editor/renderWasm";
import type { EditorSession } from "./useEditorSession";
import { failureWords } from "../../lib/failureWords";

/**
 * Opens the page each of `claims` cites, one at a time, and keeps what it says in the session, where Checks and the publish dialog read it.
 * Answers with why it stopped early, or `null` when it got through.
 */
export async function readSources(
  session: Pick<EditorSession, "markdown" | "setClaimVerdicts">,
  claims: ExtractedClaim[],
  { onStep, stopped }: { onStep?: (done: number, claim: ExtractedClaim) => void; stopped?: () => boolean } = {},
): Promise<string | null> {
  const document = session.markdown();
  for (const [index, claim] of claims.entries()) {
    if (stopped?.()) return null;
    onStep?.(index, claim);
    try {
      const verdict = await adminVerifyClaim(document, claim.id);
      session.setClaimVerdicts((known) => ({ ...known, [claim.id]: verdict }));
    } catch (error) {
      return failureWords(error, "A page could not be checked. Try again in a moment.");
    }
  }
  return null;
}

/** Puts the draft's claims next to those of the author's other posts, and keeps the pairs and which claims were compared. */
export async function comparePosts(session: Pick<EditorSession, "markdown" | "initial" | "rendered" | "setComparisons" | "setComparedClaims">): Promise<CompareReport> {
  const claims = session.rendered?.claims ?? [];
  const report = await adminCompareClaims(session.markdown(), session.initial.slug);
  session.setComparisons(report.comparisons);
  session.setComparedClaims(new Set(claims.map((claim) => claim.id)));
  return report;
}
