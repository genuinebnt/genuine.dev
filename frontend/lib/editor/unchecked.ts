/**
 * What the review before publishing has not looked at (AGENT-PLAN §34 W7). The checks that need more than the text (opening the cited
 * pages, the author's other posts, running the code) run when asked, so a dialog that listed only findings would read as a pass
 * for everything nobody checked.
 */
import type { ClaimVerdict } from "./claimVerdicts";
import { citesPage } from "./claims";
import type { ExtractedClaim } from "./renderWasm";

export type Unchecked = {
  id: "sources" | "unreadable" | "posts" | "code";
  title: string;
  detail: string;
  /** False when nothing here can run it, for example when the site has no sandbox. */
  canRun: boolean;
};

export type LookedAt = {
  claims: ExtractedClaim[];
  verdicts: Record<string, ClaimVerdict>;
  /** The claims that were put next to the author's other posts, by id. */
  compared: ReadonlySet<string>;
  /** How many runnable blocks there are, and how many have a result for the code they hold now. */
  runnable: number;
  tested: number;
  /** Whether the site can run code; `null` until it has answered. */
  sandbox: { available: boolean; reason: string | null } | null;
};

const many = (count: number, one: string, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;

/** The gaps, in the order a reader would mind them. */
export function uncheckedIn({ claims, verdicts, compared, runnable, tested, sandbox }: LookedAt): Unchecked[] {
  const gaps: Unchecked[] = [];
  const unread = claims.filter((claim) => citesPage(claim) && !verdicts[claim.id]).length;
  if (unread > 0) gaps.push({ id: "sources", title: `${many(unread, "cited claim")} not checked`, detail: `The page${unread === 1 ? "" : "s"} you link ${unread === 1 ? "was" : "were"} not opened to see whether ${unread === 1 ? "it says" : "they say"} so`, canRun: true });
  const unreadable = claims.filter((claim) => verdicts[claim.id]?.verdict === "unverifiable").length;
  if (unreadable > 0) gaps.push({ id: "unreadable", title: `${many(unreadable, "cited claim")} could not be settled`, detail: "The page could not be read, or it takes a person to judge; AI tab, Check claims shows each", canRun: false });
  if (claims.some((claim) => !compared.has(claim.id))) gaps.push({ id: "posts", title: "Not compared with your other posts", detail: "Another post may give a different figure for the same thing", canRun: true });
  const unrun = runnable - tested;
  if (unrun > 0) {
    const off = sandbox !== null && !sandbox.available;
    gaps.push({ id: "code", title: `${many(unrun, "code block")} not run`, detail: off ? (sandbox.reason ?? "Running code isn't set up on this site") : "Readers can press Run on it, so it should pass", canRun: !off });
  }
  return gaps;
}
