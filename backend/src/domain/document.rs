use serde_json::Value as JsonValue;
use time::OffsetDateTime;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Post,
    Project,
    Page,
    Wiki,
}

impl Kind {
    pub fn as_str(&self) -> &'static str {
        match self {
            Kind::Post => "post",
            Kind::Project => "project",
            Kind::Page => "page",
            Kind::Wiki => "wiki",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "post" => Some(Kind::Post),
            "project" => Some(Kind::Project),
            "page" => Some(Kind::Page),
            "wiki" => Some(Kind::Wiki),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Draft,
    Published,
}

impl Status {
    pub fn as_str(&self) -> &'static str {
        match self {
            Status::Draft => "draft",
            Status::Published => "published",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "draft" => Some(Status::Draft),
            "published" => Some(Status::Published),
            _ => None,
        }
    }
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
    /// The page's words as a reader sees them, rendered with `body_html`; what
    /// full-text search indexes (weighted below the title and summary).
    pub search_text: String,
    pub reading_min: i32,
    pub status: Status,
    pub cover_image: Option<String>,
    /// Freeform JSON bag for series membership (`{series:{name,part}}`),
    /// wiki/book placement (`{wiki:{book,parent,order}}` — `book`/`parent`
    /// are slugs, `parent: null` marks a book root; nesting depth is just
    /// how long the `parent` chain runs, no schema change needed to go
    /// deeper), featured flag (`{featured:true}`), tech stack, links, etc.
    pub metadata: JsonValue,
    pub published_at: Option<OffsetDateTime>,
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
        Kind::Project => Some(format!("/projects/{slug}")),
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
}
