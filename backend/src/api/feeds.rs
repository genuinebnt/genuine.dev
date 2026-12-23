//! Machine-facing routes: health, RSS, Atom + JSON feeds (site-wide, per topic, per series), sitemap.

use std::borrow::Cow;
use std::collections::BTreeSet;

use axum::extract::{Path, State};
use axum::http::header;
use axum::response::{IntoResponse, Response};
use serde_json::json;
use sqlx::PgPool;
use time::format_description::well_known::{Rfc2822, Rfc3339};

use crate::api::{ApiError, site_blob};
use crate::app::ports::{ContentRepository, Listing};
use crate::config::site_url;
use crate::cpu;
use crate::domain::feed_settings::{FeedContent, FeedSettings};
use crate::domain::{Document, Kind};
use crate::domain::{WRITING_PATH, metadata_topic, post_path, topic_path};
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::changes::PgDocumentChanges;
use crate::infra::links::SlugIndex;
use render::{MarkdownRenderer, Renderer};

const CHANGELOG_FEED_ITEMS: i64 = 50;

pub async fn healthz() -> &'static str {
    "ok"
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// Which posts a feed carries: everything, one topic's (`/topics/{key}.xml`), one
/// series' parts (`/series/{slug}.xml`) or the TIL notes (`/til.xml`).
enum FeedScope {
    All,
    Til,
    Topic(String),
    Series { slug: String, name: String },
}

impl FeedScope {
    fn title(&self) -> String {
        match self {
            FeedScope::All => "Genuine's blog".to_owned(),
            FeedScope::Til => "Genuine's blog · TIL".to_owned(),
            FeedScope::Topic(key) => format!("Genuine's blog · {key}"),
            FeedScope::Series { name, .. } => format!("Genuine's blog · {name} (series)"),
        }
    }

    fn path(&self, format: FeedFormat) -> String {
        match self {
            FeedScope::All => format!("/feed.{}", format.extension()),
            FeedScope::Til => format!("/til.{}", format.extension()),
            FeedScope::Topic(key) => format!("{}.{}", topic_path(key), format.extension()),
            FeedScope::Series { slug, .. } => format!("/series/{slug}.{}", format.extension()),
        }
    }
}

#[derive(Clone, Copy)]
enum FeedFormat {
    Rss,
    Atom,
    Json,
}

impl FeedFormat {
    fn extension(self) -> &'static str {
        match self {
            FeedFormat::Rss => "xml",
            FeedFormat::Atom => "atom",
            FeedFormat::Json => "json",
        }
    }
}

/// Splits a feed's file name (`rust.xml`, `lock-free.json`) into its key and format.
fn parse_feed_file(file: &str) -> Option<(String, FeedFormat)> {
    let (key, extension) = file.rsplit_once('.')?;
    let format = match extension {
        "xml" => FeedFormat::Rss,
        "atom" => FeedFormat::Atom,
        "json" => FeedFormat::Json,
        _ => return None,
    };
    let key = key.trim().to_lowercase();
    (!key.is_empty()).then_some((key, format))
}

async fn feed_settings(settings: &SharedSiteSettingsRepo) -> FeedSettings {
    site_blob::load::<FeedSettings>(settings)
        .await
        .unwrap_or_else(|_| {
            tracing::error!("could not load feed settings, using the defaults");
            FeedSettings::default()
        })
}

async fn published_posts(content_repo: &SharedContentRepo) -> Listing {
    content_repo
        .list_published_posts()
        .await
        .unwrap_or_else(|err| {
            tracing::error!("could not load posts for feed, serving empty: {err}");
            Listing::default()
        })
}

async fn published_notes(content_repo: &SharedContentRepo) -> Listing {
    content_repo
        .list_published_by_kind(Kind::Til.as_str())
        .await
        .unwrap_or_else(|err| {
            tracing::error!("could not load TILs for feed, serving empty: {err}");
            Listing::default()
        })
}

/// A feed reader has none of the site's CSS or scripts, so a post that uses `:::` blocks goes out as its plain-Markdown
/// fallback (a callout as a labelled quote, tabs as headings, a figure as its caption) rendered to HTML, never as the
/// site's block markup. A post with no block keeps the HTML stored at save.
fn feed_body<'a>(
    post: &'a Document,
    renderer: &MarkdownRenderer,
    index: &SlugIndex,
) -> Cow<'a, str> {
    if post.kind != Kind::Post || !uses_directives(&post.body_markdown) {
        return Cow::Borrowed(&post.body_html);
    }
    let plain = render::fallback::plain_markdown(&post.body_markdown);
    Cow::Owned(renderer.render(&plain, index).html)
}

/// True when some line opens a `:::` block (a fence inside a code block does not count, but a rare false positive only
/// costs one extra render).
fn uses_directives(markdown: &str) -> bool {
    markdown
        .lines()
        .any(|line| line.trim_start().starts_with(":::"))
}

/// Where a feed item links: a TIL has its own address, everything else is a post.
fn document_path(document: &Document) -> String {
    match document.kind {
        Kind::Til => format!("/til/{}", document.slug),
        _ => post_path(&document.slug),
    }
}

/// The posts of `published` a feed carries, newest first (a series is not in reading order).
fn in_scope<'a>(published: &'a [Document], scope: &FeedScope) -> Vec<&'a Document> {
    let mut posts: Vec<&Document> = published
        .iter()
        .filter(|post| match scope {
            FeedScope::All | FeedScope::Til => true,
            FeedScope::Topic(key) => metadata_topic(&post.metadata) == *key,
            FeedScope::Series { slug, .. } => is_part_of(post, slug),
        })
        .collect();
    if matches!(scope, FeedScope::Series { .. }) {
        posts.sort_by_key(|part| std::cmp::Reverse(part.published_at()));
    }
    posts
}

fn is_part_of(post: &Document, slug: &str) -> bool {
    post.series
        .as_ref()
        .is_some_and(|series| series.slug == slug)
}

pub async fn feed(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> impl IntoResponse {
    let posts = published_posts(&content_repo).await;
    render_feed(
        &FeedScope::All,
        FeedFormat::Rss,
        &posts,
        feed_settings(&settings).await,
    )
}

pub async fn feed_atom(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> impl IntoResponse {
    let posts = published_posts(&content_repo).await;
    render_feed(
        &FeedScope::All,
        FeedFormat::Atom,
        &posts,
        feed_settings(&settings).await,
    )
}

pub async fn feed_json(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> impl IntoResponse {
    let posts = published_posts(&content_repo).await;
    render_feed(
        &FeedScope::All,
        FeedFormat::Json,
        &posts,
        feed_settings(&settings).await,
    )
}

/// `GET /changelog.xml`: the latest change notes across the site, newest first.
pub async fn changelog_feed(State(pool): State<PgPool>) -> impl IntoResponse {
    let rows = PgDocumentChanges::new(pool)
        .changelog(None, None, CHANGELOG_FEED_ITEMS)
        .await
        .unwrap_or_else(|err| {
            tracing::error!("could not load change notes for feed, serving empty: {err}");
            Vec::new()
        });
    let base = site_url();
    let items: String = rows
        .iter()
        .map(|row| {
            let url = format!("{base}{}#changes", crate::api::changes::document_path(&row.kind, &row.slug));
            let published = row.created_at.format(&Rfc2822).unwrap_or_default();
            format!(
                "<item><title>{title}</title><link>{url}</link><guid isPermaLink=\"false\">{base}/changelog#{id}</guid>\
                 <pubDate>{published}</pubDate><description>{note}</description></item>",
                title = xml_escape(&row.title),
                id = row.id,
                note = xml_escape(&row.note),
            )
        })
        .collect();
    let xml = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><rss version=\"2.0\"><channel>\
         <title>Changelog</title><link>{base}/changelog</link>\
         <description>What changed on published posts.</description>{items}</channel></rss>"
    );
    (
        [(header::CONTENT_TYPE, "application/rss+xml; charset=utf-8")],
        xml,
    )
}

/// `GET /til.xml`: the TIL notes, newest first. Empty rather than 404, since the page exists from day one.
pub async fn til_feed(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> impl IntoResponse {
    let notes = published_notes(&content_repo).await;
    render_feed(
        &FeedScope::Til,
        FeedFormat::Rss,
        &notes,
        feed_settings(&settings).await,
    )
}

/// `GET /til.atom`: the same notes as Atom.
pub async fn til_feed_atom(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> impl IntoResponse {
    let notes = published_notes(&content_repo).await;
    render_feed(
        &FeedScope::Til,
        FeedFormat::Atom,
        &notes,
        feed_settings(&settings).await,
    )
}

/// `GET /til.json`: the same notes as JSON Feed.
pub async fn til_feed_json(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> impl IntoResponse {
    let notes = published_notes(&content_repo).await;
    render_feed(
        &FeedScope::Til,
        FeedFormat::Json,
        &notes,
        feed_settings(&settings).await,
    )
}

/// `GET /topics/{key}.xml` and `/topics/{key}.json`: one topic's posts. A topic with
/// no published post is a 404, so a typo doesn't subscribe anyone to an empty feed.
pub async fn topic_feed(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(file): Path<String>,
) -> Result<Response, ApiError> {
    let options = topic_feed_options(&settings).await?;
    let (key, format) = parse_feed_file(&file).ok_or(ApiError::NotFound)?;
    scoped_feed(&content_repo, FeedScope::Topic(key), format, options).await
}

/// `GET /series/{slug}.xml` and `/series/{slug}.json`: one series' published parts. A
/// series with none is a 404, like a topic with none.
pub async fn series_feed(
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(file): Path<String>,
) -> Result<Response, ApiError> {
    let options = topic_feed_options(&settings).await?;
    let (slug, format) = parse_feed_file(&file).ok_or(ApiError::NotFound)?;
    let published = published_posts(&content_repo).await;
    let name = published
        .iter()
        .find(|post| is_part_of(post, &slug))
        .and_then(|part| part.series.as_ref())
        .map(|placement| placement.name.clone())
        .ok_or(ApiError::NotFound)?;
    Ok(render_feed(
        &FeedScope::Series { slug, name },
        format,
        &published,
        options,
    ))
}

/// The settings a topic or series feed is rendered with; the feed does not exist while the owner has them off.
async fn topic_feed_options(settings: &SharedSiteSettingsRepo) -> Result<FeedSettings, ApiError> {
    let options = feed_settings(settings).await;
    options
        .topic_feeds
        .then_some(options)
        .ok_or(ApiError::NotFound)
}

async fn scoped_feed(
    content_repo: &SharedContentRepo,
    scope: FeedScope,
    format: FeedFormat,
    options: FeedSettings,
) -> Result<Response, ApiError> {
    let published = published_posts(content_repo).await;
    if in_scope(&published, &scope).is_empty() {
        return Err(ApiError::NotFound);
    }
    Ok(render_feed(&scope, format, &published, options))
}

/// The feed of `scope` out of everything `published`. A post's text is only made ready for a feed that carries it: that is the
/// slow part, 300 ms for forty posts.
fn render_feed(
    scope: &FeedScope,
    format: FeedFormat,
    published: &[Document],
    options: FeedSettings,
) -> Response {
    let mut posts = in_scope(published, scope);
    if let Some(limit) = options.items.limit() {
        posts.truncate(limit);
    }
    let items: Vec<FeedItem<'_>> = match options.content {
        FeedContent::Summary => posts
            .into_iter()
            .map(|post| FeedItem { post, body: None })
            .collect(),
        FeedContent::Full => cpu::in_place(|| {
            let index = SlugIndex::from_documents(published.iter());
            let renderer = MarkdownRenderer::new();
            posts
                .into_iter()
                .map(|post| FeedItem {
                    post,
                    body: Some(feed_body(post, &renderer, &index)),
                })
                .collect()
        }),
    };
    match format {
        FeedFormat::Rss => (
            [(header::CONTENT_TYPE, "application/rss+xml; charset=utf-8")],
            rss(scope, &items),
        )
            .into_response(),
        FeedFormat::Atom => (
            [(header::CONTENT_TYPE, "application/atom+xml; charset=utf-8")],
            atom(scope, &items),
        )
            .into_response(),
        FeedFormat::Json => (
            [(header::CONTENT_TYPE, "application/feed+json; charset=utf-8")],
            json_feed(scope, &items),
        )
            .into_response(),
    }
}

/// A post as a feed lists it: with its whole text when the feed carries it.
struct FeedItem<'a> {
    post: &'a Document,
    body: Option<Cow<'a, str>>,
}

/// A feed reader has no site to resolve `/media/x.png` against, so a root-relative link or image in
/// a post's HTML gets the site's address in front of it. `//host/…` is already absolute and stays.
fn absolute_links(html: &str, base: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut rest = html;
    while let Some(at) = rest.find("=\"/") {
        let (before, after) = rest.split_at(at + 2);
        out.push_str(before);
        if !after[1..].starts_with('/') {
            out.push_str(base);
        }
        rest = after;
    }
    out.push_str(rest);
    out
}

fn rss(scope: &FeedScope, items: &[FeedItem<'_>]) -> String {
    let base = site_url();
    let items: String = items
        .iter()
        .map(|FeedItem { post: p, body }| {
            let desc = xml_escape(p.summary.as_deref().unwrap_or(""));
            let date = p
                .published_at()
                .and_then(|d| d.format(&Rfc2822).ok())
                .map(|d| format!("<pubDate>{d}</pubDate>"))
                .unwrap_or_default();
            let body = if let Some(body) = body {
                // CDATA cannot contain its own terminator, so the one sequence that would end it early is split.
                let html = absolute_links(body, &base).replace("]]>", "]]]]><![CDATA[>");
                format!("<content:encoded><![CDATA[{html}]]></content:encoded>")
            } else {
                String::new()
            };
            format!(
                "<item><title>{}</title><link>{base}{path}</link><guid>{base}{path}</guid>\
                 <description>{desc}</description>{body}{date}</item>",
                xml_escape(&p.title),
                path = document_path(p)
            )
        })
        .collect();
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><rss version=\"2.0\" xmlns:content=\"http://purl.org/rss/1.0/modules/content/\"><channel>\
         <title>{title}</title><link>{base}</link>\
         <description>Writing on Rust, systems, and security.</description>{items}</channel></rss>",
        title = xml_escape(&scope.title())
    )
}

/// Atom 1.0 — the same items as the RSS feed. Atom requires an `updated` on the feed and on
/// every entry, so an item with no publish date falls back to the feed's newest one.
fn atom(scope: &FeedScope, items: &[FeedItem<'_>]) -> String {
    let base = site_url();
    let stamp = |post: &Document| post.published_at().and_then(|d| d.format(&Rfc3339).ok());
    let feed_updated = items
        .iter()
        .filter_map(|item| stamp(item.post))
        .max()
        .unwrap_or_else(|| "1970-01-01T00:00:00Z".to_owned());
    let entries: String = items
        .iter()
        .map(|FeedItem { post: p, body }| {
            let url = format!("{base}{}", document_path(p));
            let summary = p
                .summary
                .as_deref()
                .map(|text| format!("<summary>{}</summary>", xml_escape(text)))
                .unwrap_or_default();
            let content = if let Some(body) = body {
                let html = xml_escape(&absolute_links(body, &base));
                format!("<content type=\"html\">{html}</content>")
            } else {
                String::new()
            };
            format!(
                "<entry><title>{title}</title><link href=\"{url}\"/><id>{url}</id>\
                 <updated>{updated}</updated>{summary}{content}</entry>",
                title = xml_escape(&p.title),
                updated = stamp(p).unwrap_or_else(|| feed_updated.clone()),
            )
        })
        .collect();
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><feed xmlns=\"http://www.w3.org/2005/Atom\">\
         <title>{title}</title><link href=\"{base}\"/>\
         <link rel=\"self\" href=\"{base}{own}\"/><id>{base}{own}</id>\
         <updated>{feed_updated}</updated>{entries}</feed>",
        title = xml_escape(&scope.title()),
        own = scope.path(FeedFormat::Atom),
    )
}

/// JSON Feed 1.1 — same content as the RSS feed, machine-friendlier.
fn json_feed(scope: &FeedScope, items: &[FeedItem<'_>]) -> String {
    let base = site_url();
    let items: Vec<_> = items
        .iter()
        .map(|FeedItem { post: p, body }| {
            let url = format!("{base}{}", document_path(p));
            let mut item = json!({ "id": url, "url": url, "title": p.title });
            if let Some(summary) = &p.summary {
                item["summary"] = json!(summary);
                item["content_text"] = json!(summary);
            }
            if let Some(body) = body {
                item["content_html"] = json!(absolute_links(body, &base));
            }
            if let Some(date) = p.published_at().and_then(|d| d.format(&Rfc3339).ok()) {
                item["date_published"] = json!(date);
            }
            item
        })
        .collect();
    let feed = json!({
        "version": "https://jsonfeed.org/version/1.1",
        "title": scope.title(),
        "home_page_url": base,
        "feed_url": format!("{base}{}", scope.path(FeedFormat::Json)),
        "items": items,
    });
    serde_json::to_string(&feed).unwrap_or_else(|err| {
        // `feed` is a `json!` value we built above, so this is unreachable in
        // practice — logged rather than left silent in case that ever changes.
        tracing::error!("could not encode JSON feed: {err}");
        "{}".to_owned()
    })
}

pub async fn sitemap(State(content_repo): State<SharedContentRepo>) -> impl IntoResponse {
    let posts = published_posts(&content_repo).await;
    let notes = published_notes(&content_repo).await;
    let base = site_url();
    // The public index routes, which is all of them that are not behind /admin.
    // Anything listed here has to actually resolve — a sitemap that advertises
    // a 404 is worse than one that omits the page.
    let mut urls = String::new();
    for path in ["/", WRITING_PATH, "/series", "/wiki", "/til"] {
        urls.push_str(&format!("<url><loc>{base}{path}</loc></url>"));
    }
    let topics: BTreeSet<String> = posts
        .iter()
        .map(|p| metadata_topic(&p.metadata))
        .filter(|key| !key.is_empty())
        .collect();
    for key in topics {
        urls.push_str(&format!("<url><loc>{base}{}</loc></url>", topic_path(&key)));
    }
    for p in posts.iter() {
        urls.push_str(&format!(
            "<url><loc>{base}{}</loc></url>",
            post_path(&p.slug)
        ));
    }
    for note in notes.iter() {
        urls.push_str(&format!(
            "<url><loc>{base}{}</loc></url>",
            document_path(note)
        ));
    }
    let body = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
         <urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">{urls}</urlset>"
    );
    (
        [(
            axum::http::header::CONTENT_TYPE,
            "application/xml; charset=utf-8",
        )],
        body,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_root_relative_link_gets_the_site_address_and_an_absolute_one_does_not() {
        let html = r#"<a href="/post/a">a</a><img src="/media/x.png"><a href="https://x.dev/y">y</a><img src="//cdn.dev/z.png">"#;
        let fixed = absolute_links(html, "https://blog.dev");
        assert!(fixed.contains(r#"href="https://blog.dev/post/a""#));
        assert!(fixed.contains(r#"src="https://blog.dev/media/x.png""#));
        assert!(fixed.contains(r#"href="https://x.dev/y""#));
        assert!(fixed.contains(r#"src="//cdn.dev/z.png""#));
    }

    #[test]
    fn atom_feed_gives_every_entry_an_updated_stamp_and_escapes_titles() {
        let published = Document {
            id: uuid::Uuid::nil(),
            slug: "pin".to_owned(),
            kind: Kind::Post,
            title: "Pin <and> Unpin".to_owned(),
            summary: None,
            body_markdown: String::new(),
            body_html: String::new(),
            reading_min: 5,
            lifecycle: crate::domain::Lifecycle::Published {
                at: time::OffsetDateTime::UNIX_EPOCH,
            },
            cover_image: None,
            series: None,
            metadata: json!({}),
            updated_at: time::OffsetDateTime::UNIX_EPOCH,
        };
        let item = FeedItem {
            post: &published,
            body: None,
        };
        let feed = atom(&FeedScope::Topic("rust".to_owned()), &[item]);
        assert!(feed.contains("<title>Pin &lt;and&gt; Unpin</title>"));
        assert_eq!(feed.matches("<updated>").count(), 2, "feed plus its entry");
        assert!(feed.contains("/topics/rust.atom"));
    }

    fn post_with(body_markdown: &str, body_html: &str) -> Document {
        Document {
            id: uuid::Uuid::nil(),
            slug: "locks".to_owned(),
            kind: Kind::Post,
            title: "Locks".to_owned(),
            summary: None,
            body_markdown: body_markdown.to_owned(),
            body_html: body_html.to_owned(),
            reading_min: 1,
            lifecycle: crate::domain::Lifecycle::Published {
                at: time::OffsetDateTime::UNIX_EPOCH,
            },
            cover_image: None,
            series: None,
            metadata: json!({}),
            updated_at: time::OffsetDateTime::UNIX_EPOCH,
        }
    }

    #[test]
    fn a_post_with_blocks_goes_to_feeds_as_its_plain_fallback_and_one_without_keeps_its_stored_html()
     {
        let index = SlugIndex::from_documents(std::iter::empty());
        let renderer = MarkdownRenderer::new();
        let body = |markdown: &str, html: &str| {
            feed_body(&post_with(markdown, html), &renderer, &index).into_owned()
        };

        let callout = body(
            ":::callout warn \"Heads up\"\nCheck the lock.\n:::",
            "<div class=\"callout callout-warn\">site markup</div>",
        );
        assert!(callout.contains("<blockquote>") && callout.contains("Heads up"));
        assert!(!callout.contains("callout") && !callout.contains("site markup"));
        assert_eq!(body("Just a paragraph.", "<p>stored</p>"), "<p>stored</p>");
    }

    #[test]
    fn feed_file_names_its_key_and_format() {
        let (key, format) = parse_feed_file("Rust.json").expect("parses");
        assert_eq!(key, "rust");
        assert!(matches!(format, FeedFormat::Json));
        assert!(matches!(
            parse_feed_file("distributed.xml"),
            Some((_, FeedFormat::Rss))
        ));
    }

    #[test]
    fn feed_file_rejects_other_extensions_and_blank_keys() {
        assert!(parse_feed_file("rust.rdf").is_none());
        assert!(parse_feed_file("rust").is_none());
        assert!(parse_feed_file(".xml").is_none());
    }
}
