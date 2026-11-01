//! Machine-facing routes: health, RSS + JSON feeds (with optional `?tag=`), sitemap.

use axum::extract::{Query, State};
use axum::response::IntoResponse;
use serde::Deserialize;
use serde_json::json;
use time::format_description::well_known::{Rfc2822, Rfc3339};

use crate::app::ports::ContentRepository;
use crate::config::site_url;
use crate::domain::Document;
use crate::domain::{WRITING_PATH, post_path};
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
    /// A topic key (`metadata.topic`): the "Follow <topic>" feed on the reading pages.
    topic: Option<String>,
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

/// Published posts, optionally narrowed to a tag and a topic (both case-insensitive).
async fn feed_posts(content_repo: &SharedContentRepo, q: &FeedQuery) -> Vec<Document> {
    let posts = match content_repo.list_published_posts().await {
        Ok(posts) => posts,
        Err(err) => {
            tracing::error!("could not load posts for feed, serving empty: {err}");
            Vec::new()
        }
    };
    posts
        .into_iter()
        .filter(|p| {
            q.tag.as_deref().is_none_or(|t| {
                post_tags(&p.metadata)
                    .iter()
                    .any(|x| x.eq_ignore_ascii_case(t))
            })
        })
        .filter(|p| {
            q.topic.as_deref().is_none_or(|topic| {
                p.metadata
                    .get("topic")
                    .and_then(|v| v.as_str())
                    .is_some_and(|key| key.eq_ignore_ascii_case(topic))
            })
        })
        .collect()
}

pub async fn feed(
    State(content_repo): State<SharedContentRepo>,
    Query(q): Query<FeedQuery>,
) -> impl IntoResponse {
    let posts = feed_posts(&content_repo, &q).await;
    let base = site_url();
    let suffix: String = [
        q.topic.as_deref().map(|t| format!(" · {}", xml_escape(t))),
        q.tag.as_deref().map(|t| format!(" · #{}", xml_escape(t))),
    ]
    .into_iter()
    .flatten()
    .collect();
    let items: String = posts
        .iter()
        .map(|p| {
            let desc = xml_escape(p.summary.as_deref().unwrap_or(""));
            let date = p
                .published_at()
                .and_then(|d| d.format(&Rfc2822).ok())
                .map(|d| format!("<pubDate>{d}</pubDate>"))
                .unwrap_or_default();
            format!(
                "<item><title>{}</title><link>{base}{path}</link><guid>{base}{path}</guid>\
                 <description>{desc}</description>{date}</item>",
                xml_escape(&p.title),
                path = post_path(&p.slug)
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
    let posts = feed_posts(&content_repo, &q).await;
    let base = site_url();
    let items: Vec<_> = posts
        .iter()
        .map(|p| {
            let url = format!("{base}{}", post_path(&p.slug));
            let mut item = json!({ "id": url, "url": url, "title": p.title });
            if let Some(summary) = &p.summary {
                item["summary"] = json!(summary);
                item["content_text"] = json!(summary);
            }
            if let Some(date) = p.published_at().and_then(|d| d.format(&Rfc3339).ok()) {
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
    let base = site_url();
    // The public index routes, which is all of them that are not behind /admin.
    // Anything listed here has to actually resolve — a sitemap that advertises
    // a 404 is worse than one that omits the page.
    let mut urls = String::new();
    for path in ["/", WRITING_PATH, "/series", "/tags", "/wiki"] {
        urls.push_str(&format!("<url><loc>{base}{path}</loc></url>"));
    }
    for p in posts {
        urls.push_str(&format!(
            "<url><loc>{base}{}</loc></url>",
            post_path(&p.slug)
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
