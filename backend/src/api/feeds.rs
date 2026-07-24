//! Machine-facing routes: health, RSS + JSON feeds (with optional `?tag=`), sitemap.

use axum::extract::{Query, State};
use axum::response::IntoResponse;
use serde::Deserialize;
use serde_json::json;
use time::format_description::well_known::{Rfc2822, Rfc3339};

use crate::app::ports::ContentRepository;
use crate::config::site_url;
use crate::domain::Document;
use crate::infra::cache::SharedContentRepo;

pub async fn healthz() -> &'static str {
    "ok"
}

/// Receiver for `Content-Security-Policy-Report-Only` violation reports. Logs the
/// (truncated) report so we can tune the policy before enforcing it.
pub async fn csp_report(body: axum::body::Bytes) -> axum::http::StatusCode {
    let text = String::from_utf8_lossy(&body);
    let snippet: String = text.chars().take(2000).collect();
    tracing::warn!(target: "csp", "CSP report: {snippet}");
    axum::http::StatusCode::NO_CONTENT
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

#[derive(Deserialize, Default)]
pub struct FeedQuery {
    tag: Option<String>,
}

fn post_tags(metadata: &serde_json::Value) -> Vec<String> {
    metadata
        .get("tags")
        .and_then(|t| t.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

/// Published posts, optionally narrowed to a single tag (case-insensitive).
async fn feed_posts(content_repo: &SharedContentRepo, tag: &Option<String>) -> Vec<Document> {
    let posts = match content_repo.list_published_posts().await {
        Ok(posts) => posts,
        Err(err) => {
            tracing::error!("could not load posts for feed, serving empty: {err}");
            Vec::new()
        }
    };
    match tag {
        Some(t) => posts
            .into_iter()
            .filter(|p| {
                post_tags(&p.metadata)
                    .iter()
                    .any(|x| x.eq_ignore_ascii_case(t))
            })
            .collect(),
        None => posts,
    }
}

pub async fn feed(
    State(content_repo): State<SharedContentRepo>,
    Query(q): Query<FeedQuery>,
) -> impl IntoResponse {
    let posts = feed_posts(&content_repo, &q.tag).await;
    let base = site_url();
    let suffix = q
        .tag
        .as_deref()
        .map(|t| format!(" · #{}", xml_escape(t)))
        .unwrap_or_default();
    let items: String = posts
        .iter()
        .map(|p| {
            let desc = xml_escape(p.summary.as_deref().unwrap_or(""));
            let date = p
                .published_at
                .and_then(|d| d.format(&Rfc2822).ok())
                .map(|d| format!("<pubDate>{d}</pubDate>"))
                .unwrap_or_default();
            format!(
                "<item><title>{}</title><link>{base}/blog/{}</link><guid>{base}/blog/{}</guid>\
                 <description>{desc}</description>{date}</item>",
                xml_escape(&p.title),
                p.slug,
                p.slug
            )
        })
        .collect();
    let body = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><rss version=\"2.0\"><channel>\
         <title>genuine·folio{suffix}</title><link>{base}</link>\
         <description>Writing on Rust, systems, and security.</description>{items}</channel></rss>"
    );
    (
        [(
            axum::http::header::CONTENT_TYPE,
            "application/rss+xml; charset=utf-8",
        )],
        body,
    )
}

/// JSON Feed 1.1 — same content as the RSS feed, machine-friendlier.
pub async fn feed_json(
    State(content_repo): State<SharedContentRepo>,
    Query(q): Query<FeedQuery>,
) -> impl IntoResponse {
    let posts = feed_posts(&content_repo, &q.tag).await;
    let base = site_url();
    let items: Vec<_> = posts
        .iter()
        .map(|p| {
            let url = format!("{base}/blog/{}", p.slug);
            let mut item = json!({ "id": url, "url": url, "title": p.title });
            if let Some(summary) = &p.summary {
                item["summary"] = json!(summary);
                item["content_text"] = json!(summary);
            }
            if let Some(date) = p.published_at.and_then(|d| d.format(&Rfc3339).ok()) {
                item["date_published"] = json!(date);
            }
            item
        })
        .collect();
    let feed = json!({
        "version": "https://jsonfeed.org/version/1.1",
        "title": format!("genuine·folio{}", q.tag.as_deref().map(|t| format!(" · #{t}")).unwrap_or_default()),
        "home_page_url": base,
        "feed_url": format!("{base}/feed.json"),
        "items": items,
    });
    (
        [(
            axum::http::header::CONTENT_TYPE,
            "application/feed+json; charset=utf-8",
        )],
        serde_json::to_string(&feed).unwrap_or_else(|err| {
            // `feed` is a `json!` value we built above, so this is unreachable in
            // practice — logged rather than left silent in case that ever changes.
            tracing::error!("could not encode JSON feed: {err}");
            "{}".to_owned()
        }),
    )
}

pub async fn sitemap(State(content_repo): State<SharedContentRepo>) -> impl IntoResponse {
    let posts = content_repo
        .list_published_posts()
        .await
        .unwrap_or_else(|err| {
            tracing::error!("could not load posts for sitemap, omitting: {err}");
            Vec::new()
        });
    let projects = content_repo
        .list_published_by_kind("project")
        .await
        .unwrap_or_else(|err| {
            tracing::error!("could not load projects for sitemap, omitting: {err}");
            Vec::new()
        });
    let base = site_url();
    let mut urls = format!(
        "<url><loc>{base}/</loc></url><url><loc>{base}/projects</loc></url>\
         <url><loc>{base}/about</loc></url>"
    );
    for p in posts {
        urls.push_str(&format!("<url><loc>{base}/blog/{}</loc></url>", p.slug));
    }
    for p in projects {
        urls.push_str(&format!("<url><loc>{base}/projects/{}</loc></url>", p.slug));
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
