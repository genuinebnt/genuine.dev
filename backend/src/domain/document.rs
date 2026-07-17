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
