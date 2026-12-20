/** What the site's feeds carry (Settings → Feeds). Mirrors `backend/src/domain/feed_settings.rs`. */
export type FeedContent = "summary" | "full";
export type FeedItems = "20" | "50" | "100" | "all";

export type FeedSettings = {
  content: FeedContent;
  items: FeedItems;
  /** Per-topic and per-series feeds exist; off, only the site-wide and TIL feeds do. */
  topic_feeds: boolean;
};

export const DEFAULT_FEED_SETTINGS: FeedSettings = { content: "summary", items: "all", topic_feeds: true };
