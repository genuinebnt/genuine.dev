use serde_json::Value as JsonValue;

use super::SeriesPlacement;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::DomainError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Post,
    Page,
    Wiki,
    /// A short note that doesn't need a full post (Extras board).
    Til,
}

impl Kind {
    pub fn as_str(&self) -> &'static str {
        match self {
            Kind::Post => "post",
            Kind::Page => "page",
            Kind::Wiki => "wiki",
            Kind::Til => "til",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "post" => Some(Kind::Post),
            "page" => Some(Kind::Page),
            "wiki" => Some(Kind::Wiki),
            "til" => Some(Kind::Til),
            _ => None,
        }
    }
}

/// Where a document is in its lifecycle, without the dates: the stored
/// `documents.status` value and the editor's requested state.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Draft,
    Scheduled,
    Published,
}

impl Status {
    pub fn as_str(&self) -> &'static str {
        match self {
            Status::Draft => "draft",
            Status::Scheduled => "scheduled",
            Status::Published => "published",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "draft" => Some(Status::Draft),
            "scheduled" => Some(Status::Scheduled),
            "published" => Some(Status::Published),
            _ => None,
        }
    }
}

/// A document's lifecycle: `Draft → Scheduled(at) → Published(at)`, and back
/// to `Draft` from either. Each state carries only the date it needs, so a
/// scheduled document always has a time and a draft never has a stale one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Lifecycle {
    Draft,
    /// Published automatically by the scheduler once `at` has passed.
    Scheduled {
        at: OffsetDateTime,
    },
    /// `at` is the first publish; saving a published document keeps it.
    Published {
        at: OffsetDateTime,
    },
}

impl Lifecycle {
    /// Rebuilds the state from the stored columns. A row that breaks the
    /// pairing (scheduled with no time, published with no date) is
    /// reported rather than silently reinterpreted.
    pub fn from_columns(
        status: Status,
        published_at: Option<OffsetDateTime>,
        scheduled_at: Option<OffsetDateTime>,
    ) -> Result<Self, DomainError> {
        match (status, published_at, scheduled_at) {
            (Status::Draft, _, _) => Ok(Lifecycle::Draft),
            (Status::Scheduled, _, Some(at)) => Ok(Lifecycle::Scheduled { at }),
            (Status::Published, Some(at), _) => Ok(Lifecycle::Published { at }),
            (Status::Scheduled, _, None) => Err(DomainError::Validation(
                "a scheduled document needs a time".to_owned(),
            )),
            (Status::Published, None, _) => Err(DomainError::Validation(
                "a published document needs a date".to_owned(),
            )),
        }
    }

    /// The state an editor save moves `current` (`None` for a new document) to.
    ///
    /// Scheduling needs a future time and is refused for a live document:
    /// taking it offline until the slot would be a surprise, so the author
    /// moves it back to draft first.
    pub fn transition(
        current: Option<Lifecycle>,
        requested: Status,
        schedule_at: Option<OffsetDateTime>,
        now: OffsetDateTime,
    ) -> Result<Self, DomainError> {
        match requested {
            Status::Draft => Ok(Lifecycle::Draft),
            Status::Published => Ok(Lifecycle::Published {
                at: current.and_then(|c| c.published_at()).unwrap_or(now),
            }),
            Status::Scheduled => {
                if let Some(Lifecycle::Published { .. }) = current {
                    return Err(DomainError::Validation(
                        "a published document can't be scheduled; move it to draft first"
                            .to_owned(),
                    ));
                }
                match schedule_at {
                    Some(at) if at > now => Ok(Lifecycle::Scheduled { at }),
                    Some(_) => Err(DomainError::Validation(
                        "the scheduled time has already passed".to_owned(),
                    )),
                    None => Err(DomainError::Validation(
                        "scheduling needs a time".to_owned(),
                    )),
                }
            }
        }
    }

    /// The published state an Undo puts a document back to, live since `at` as it was before. Unlike a
    /// `transition` to published this is a return, not a new publication.
    pub fn back_to_published(at: OffsetDateTime, now: OffsetDateTime) -> Result<Self, DomainError> {
        if at > now {
            return Err(DomainError::Validation(
                "a document can't go back to a publish date in the future".to_owned(),
            ));
        }
        Ok(Lifecycle::Published { at })
    }

    /// The published state a scheduled document moves to once its time has
    /// come, or `None` when it isn't due (or isn't scheduled).
    pub fn publish_if_due(self, now: OffsetDateTime) -> Option<Self> {
        match self {
            Lifecycle::Scheduled { at } if at <= now => Some(Lifecycle::Published { at: now }),
            _ => None,
        }
    }

    /// Whether moving from `before` (`None` for a new document) to `self` is
    /// the moment the document goes live.
    pub fn went_live_from(&self, before: Option<Lifecycle>) -> bool {
        matches!(self, Lifecycle::Published { .. })
            && !matches!(before, Some(Lifecycle::Published { .. }))
    }

    pub fn status(&self) -> Status {
        match self {
            Lifecycle::Draft => Status::Draft,
            Lifecycle::Scheduled { .. } => Status::Scheduled,
            Lifecycle::Published { .. } => Status::Published,
        }
    }

    pub fn published_at(&self) -> Option<OffsetDateTime> {
        match self {
            Lifecycle::Published { at } => Some(*at),
            _ => None,
        }
    }

    pub fn scheduled_at(&self) -> Option<OffsetDateTime> {
        match self {
            Lifecycle::Scheduled { at } => Some(*at),
            _ => None,
        }
    }
}

/// A summary as a list, a card, search or the graph prints it. The author may mark code in it with backticks; only the page's own
/// lead draws them as code, everywhere else they would show as they were typed.
pub fn plain_summary(summary: String) -> String {
    summary.replace('`', "")
}

/// A piece of content (post, project, or page). `body_html` is rendered on save.
#[derive(Debug, Clone)]
pub struct Document {
    pub id: Uuid,
    pub slug: String,
    pub kind: Kind,
    pub title: String,
    pub summary: Option<String>,
    pub body_markdown: String,
    pub body_html: String,
    pub reading_min: i32,
    pub lifecycle: Lifecycle,
    pub cover_image: Option<String>,
    pub series: Option<SeriesPlacement>,
    /// Freeform JSON bag for wiki/book placement (`{wiki:{book,parent,order}}` — `book`/`parent`
    /// are slugs, `parent: null` marks a book root; nesting depth is just
    /// how long the `parent` chain runs, no schema change needed to go
    /// deeper), featured flag (`{featured:true}`), tech stack, links, etc.
    pub metadata: JsonValue,
    /// Last saved; the Library sorts and shows this.
    pub updated_at: OffsetDateTime,
}

/// Which saved state of a document a client holds: its last-saved time in microseconds, the precision
/// Postgres stores. An editor sends the version it loaded with its save, so a save made on top of
/// someone else's is refused instead of silently replacing it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DocumentVersion(i64);

impl DocumentVersion {
    pub fn of(updated_at: OffsetDateTime) -> Self {
        Self((updated_at.unix_timestamp_nanos() / 1_000) as i64)
    }

    /// Reads the text a client sent back; `None` when it is not a version this server issued.
    pub fn parse(text: &str) -> Option<Self> {
        text.trim().trim_matches('"').parse().ok().map(Self)
    }

    /// When that save happened, for telling the author "2 min ago".
    pub fn saved_at(self) -> OffsetDateTime {
        OffsetDateTime::from_unix_timestamp_nanos(i128::from(self.0) * 1_000)
            .unwrap_or(OffsetDateTime::UNIX_EPOCH)
    }
}

impl std::fmt::Display for DocumentVersion {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        self.0.fmt(f)
    }
}

impl Document {
    pub fn status(&self) -> Status {
        self.lifecycle.status()
    }

    pub fn published_at(&self) -> Option<OffsetDateTime> {
        self.lifecycle.published_at()
    }

    /// Whether going live emails the newsletter's subscribers: yes unless the publish dialog's
    /// "Email subscribers" switch was turned off (`metadata.notify: false`).
    pub fn emails_subscribers(&self) -> bool {
        emails_subscribers(&self.metadata)
    }
}

/// [`Document::emails_subscribers`] for callers holding only the metadata.
pub fn emails_subscribers(metadata: &JsonValue) -> bool {
    metadata
        .get("notify")
        .and_then(JsonValue::as_bool)
        .unwrap_or(true)
}

/// The public URL path a document is served at, or `None` when it isn't
/// reachable — a wiki chapter with no `metadata.wiki.book` has no route to
/// live at, since every wiki URL is `/wiki/<book>/…`.
///
/// Pure so a `[[wikilink]]` can be resolved to an `href` at render time
/// without a database round trip per link (see `infra::links::SlugIndex`).
/// This mirrors the frontend's `lib/cmsPages.ts::publicDocPath` — two copies
/// of one routing table, because the renderer bakes hrefs into stored HTML on
/// the server while the admin builds "view live" links in the browser. Change
/// one, change the other.
pub fn public_path(kind: Kind, slug: &str, metadata: &JsonValue) -> Option<String> {
    let wiki_book = metadata
        .get("wiki")
        .and_then(|w| w.get("book"))
        .and_then(JsonValue::as_str);
    public_path_in_book(kind, slug, wiki_book)
}

/// The writing index; every post lives under it.
pub const WRITING_PATH: &str = "/writing";

/// Where a post is served. Feeds, emails and analytics use this, never a literal.
pub fn post_path(slug: &str) -> String {
    format!("{WRITING_PATH}/{slug}")
}

/// Where a topic's page is served.
pub fn topic_path(key: &str) -> String {
    format!("/topics/{key}")
}

/// A document's tags from `metadata.tags`, trimmed and lower-cased, blanks dropped.
pub fn metadata_tags(metadata: &JsonValue) -> Vec<String> {
    metadata
        .get("tags")
        .and_then(JsonValue::as_array)
        .map(|tags| {
            tags.iter()
                .filter_map(JsonValue::as_str)
                .map(|tag| tag.trim().to_lowercase())
                .filter(|tag| !tag.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

/// A document's topic key: `metadata.topic`, else its first tag, else empty.
/// The frontend's `deriveTopic` (`lib/topic.ts`) applies the same rule.
pub fn metadata_topic(metadata: &JsonValue) -> String {
    metadata
        .get("topic")
        .and_then(JsonValue::as_str)
        .map(|topic| topic.trim().to_lowercase())
        .filter(|topic| !topic.is_empty())
        .or_else(|| metadata_tags(metadata).into_iter().next())
        .unwrap_or_default()
}

/// [`public_path`] for callers that already know the wiki book (e.g. a scheduled publish).
pub fn public_path_in_book(kind: Kind, slug: &str, wiki_book: Option<&str>) -> Option<String> {
    match kind {
        Kind::Post => Some(post_path(slug)),
        Kind::Til => Some(format!("/til/{slug}")),
        Kind::Page if slug == "home" => Some("/".to_owned()),
        Kind::Page => Some(format!("/{slug}")),
        Kind::Wiki => {
            let book = wiki_book?;
            if slug == book {
                Some(format!("/wiki/{book}"))
            } else {
                Some(format!("/wiki/{book}/{slug}"))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn topic_prefers_the_explicit_key_and_lowercases_it() {
        assert_eq!(
            metadata_topic(&json!({ "topic": " Rust ", "tags": ["async"] })),
            "rust"
        );
    }

    #[test]
    fn topic_falls_back_to_the_first_non_blank_tag() {
        assert_eq!(
            metadata_topic(&json!({ "topic": "", "tags": [" ", "Atomics", "unsafe"] })),
            "atomics"
        );
        assert_eq!(metadata_topic(&json!({})), "");
    }

    use time::Duration;
    use time::macros::datetime;

    const NOW: OffsetDateTime = datetime!(2026-11-01 12:00 UTC);

    #[test]
    fn scheduling_a_draft_for_a_future_time_keeps_that_time() {
        let at = NOW + Duration::days(2);
        assert_eq!(
            Lifecycle::transition(Some(Lifecycle::Draft), Status::Scheduled, Some(at), NOW),
            Ok(Lifecycle::Scheduled { at })
        );
    }

    #[test]
    fn rejects_scheduling_in_the_past_or_without_a_time() {
        let past = NOW - Duration::minutes(1);
        assert!(Lifecycle::transition(None, Status::Scheduled, Some(past), NOW).is_err());
        assert!(Lifecycle::transition(None, Status::Scheduled, None, NOW).is_err());
    }

    #[test]
    fn rejects_scheduling_a_published_document() {
        let live = Lifecycle::Published {
            at: NOW - Duration::days(9),
        };
        let at = NOW + Duration::days(1);
        assert!(Lifecycle::transition(Some(live), Status::Scheduled, Some(at), NOW).is_err());
    }

    #[test]
    fn republishing_keeps_the_first_publish_date() {
        let first = NOW - Duration::days(30);
        let live = Lifecycle::Published { at: first };
        assert_eq!(
            Lifecycle::transition(Some(live), Status::Published, None, NOW),
            Ok(Lifecycle::Published { at: first })
        );
    }

    #[test]
    fn publishing_a_draft_or_scheduled_document_dates_it_now() {
        let scheduled = Lifecycle::Scheduled {
            at: NOW + Duration::days(3),
        };
        assert_eq!(
            Lifecycle::transition(Some(scheduled), Status::Published, None, NOW),
            Ok(Lifecycle::Published { at: NOW })
        );
    }

    #[test]
    fn a_scheduled_document_publishes_only_once_due() {
        let at = NOW + Duration::hours(1);
        let scheduled = Lifecycle::Scheduled { at };
        assert_eq!(scheduled.publish_if_due(NOW), None);
        assert_eq!(
            scheduled.publish_if_due(at),
            Some(Lifecycle::Published { at })
        );
        assert_eq!(Lifecycle::Draft.publish_if_due(at), None);
    }

    #[test]
    fn only_the_first_publish_counts_as_going_live() {
        let live = Lifecycle::Published { at: NOW };
        assert!(live.went_live_from(None));
        assert!(live.went_live_from(Some(Lifecycle::Draft)));
        assert!(!live.went_live_from(Some(live)));
        assert!(!Lifecycle::Draft.went_live_from(Some(live)));
    }

    #[test]
    fn rejects_stored_rows_missing_their_lifecycle_date() {
        assert!(Lifecycle::from_columns(Status::Scheduled, None, None).is_err());
        assert!(Lifecycle::from_columns(Status::Published, None, None).is_err());
        assert_eq!(
            Lifecycle::from_columns(Status::Draft, Some(NOW), None),
            Ok(Lifecycle::Draft)
        );
    }

    #[test]
    fn wiki_book_root_resolves_to_the_book_index_not_a_chapter_under_itself() {
        let metadata = serde_json::json!({ "wiki": { "book": "rust" } });
        assert_eq!(
            public_path(Kind::Wiki, "rust", &metadata).as_deref(),
            Some("/wiki/rust")
        );
        assert_eq!(
            public_path(Kind::Wiki, "ownership", &metadata).as_deref(),
            Some("/wiki/rust/ownership")
        );
    }

    #[test]
    fn a_post_lives_under_the_writing_index() {
        assert_eq!(
            public_path(Kind::Post, "lock-free-queue", &serde_json::json!({})).as_deref(),
            Some("/writing/lock-free-queue")
        );
    }

    #[test]
    fn wiki_chapter_without_a_book_has_no_public_path() {
        assert!(public_path(Kind::Wiki, "orphan", &serde_json::json!({})).is_none());
    }

    #[test]
    fn home_page_resolves_to_the_site_root() {
        let metadata = serde_json::json!({});
        assert_eq!(
            public_path(Kind::Page, "home", &metadata).as_deref(),
            Some("/")
        );
        assert_eq!(
            public_path(Kind::Page, "uses", &metadata).as_deref(),
            Some("/uses")
        );
    }

    #[test]
    fn a_version_survives_the_round_trip_through_text() {
        let saved = OffsetDateTime::from_unix_timestamp_nanos(1_766_000_000_123_456_000).unwrap();
        let version = DocumentVersion::of(saved);
        assert_eq!(DocumentVersion::parse(&version.to_string()), Some(version));
        assert_eq!(version.saved_at(), saved);
    }

    #[test]
    fn a_version_ignores_precision_postgres_does_not_keep() {
        let stored = OffsetDateTime::from_unix_timestamp_nanos(1_766_000_000_123_456_000).unwrap();
        let in_memory =
            OffsetDateTime::from_unix_timestamp_nanos(1_766_000_000_123_456_789).unwrap();
        assert_eq!(DocumentVersion::of(stored), DocumentVersion::of(in_memory));
    }

    #[test]
    fn a_version_reads_an_if_match_value_with_quotes_and_refuses_other_text() {
        assert!(DocumentVersion::parse("\"1766000000123456\"").is_some());
        assert_eq!(DocumentVersion::parse("*"), None);
        assert_eq!(DocumentVersion::parse("yesterday"), None);
    }

    #[test]
    fn emails_subscribers_unless_notify_is_false() {
        assert!(emails_subscribers(&serde_json::json!({})));
        assert!(emails_subscribers(&serde_json::json!({ "notify": true })));
        assert!(!emails_subscribers(&serde_json::json!({ "notify": false })));
        // Only a real `false` turns it off: a malformed value keeps the default.
        assert!(emails_subscribers(&serde_json::json!({ "notify": "no" })));
    }
}
