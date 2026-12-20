/** What the first-party analytics leaves out, what counts as a read, and whether the Readers view listens live (Settings → Analytics and comments). Mirrors `backend/src/domain/analytics_rules.rs`. */
export type ReadDepthRule = "50" | "75" | "100";
export type ReadSecondsRule = "0" | "10" | "30" | "60";

export type AnalyticsRules = {
  /** A browser signed in as the owner sends no page-view beacons. */
  skip_owner_visits: boolean;
  /** A view is a read once it got this far (percent of the page) and stayed this long (seconds). */
  read_depth: ReadDepthRule;
  read_seconds: ReadSecondsRule;
  /** Off, the Readers view shows what it fetched and opens no live socket. */
  live_view: boolean;
};

export const DEFAULT_ANALYTICS_RULES: AnalyticsRules = { skip_owner_visits: false, read_depth: "100", read_seconds: "0", live_view: true };

/** The column and tile title for the read share: the board's "Read to end" while a read still means the whole page. */
export function readShareLabel(rules: Pick<AnalyticsRules, "read_depth" | "read_seconds">): string {
  return rules.read_depth === "100" && rules.read_seconds === "0" ? "Read to end" : "Finished reading";
}

/** The rule in words, for the line under the figure and the settings help. */
export function readRuleSentence(rules: Pick<AnalyticsRules, "read_depth" | "read_seconds">): string {
  const depth = rules.read_depth === "100" ? "reached the end" : `got ${rules.read_depth}% down`;
  return rules.read_seconds === "0" ? `Views that ${depth}` : `Views that ${depth} and stayed ${rules.read_seconds} seconds`;
}
