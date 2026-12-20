/** What the first-party analytics leaves out (Settings → Analytics and comments). Mirrors `backend/src/domain/analytics_rules.rs`. */
export type AnalyticsRules = {
  /** A browser signed in as the owner sends no page-view beacons. */
  skip_owner_visits: boolean;
};

export const DEFAULT_ANALYTICS_RULES: AnalyticsRules = { skip_owner_visits: false };
