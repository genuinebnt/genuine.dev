//! Reader search: `/api/search` (the server's tiers) and `/api/search/index`
//! (what the ⌘K type-ahead searches in the browser).

use std::time::Duration;

use axum::Json;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use sqlx::PgPool;
use std::sync::Arc;

use crate::api::error::ApiError;
use crate::api::site_blob;
use crate::domain::metadata_registry::for_readers;
use crate::domain::search::{fuzzy_phrase, guess_from_path, prefix_tsquery_with};
use crate::domain::search_settings::SearchSettings;
use crate::domain::{Kind, plain_summary, public_path};
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::search;

/// Meaning queries call the embedding provider; this caps what one reader can spend.
const MEANING_PER_MINUTE: usize = 30;
/// Shorter than this, a query embeds to noise.
const MEANING_MIN_CHARS: usize = 3;
/// How many "did you mean" links a 404 shows.
const SUGGESTIONS: i64 = 3;

#[derive(Deserialize)]
pub struct SearchQ {
    q: String,
}

/// A full-text hit: everything a listing needs, plus why it matched and where it lives.
#[derive(Serialize)]
pub struct TextItem {
    slug: String,
    title: String,
    summary: Option<String>,
    reading_min: i32,
    date: Option<String>,
    metadata: JsonValue,
    kind: String,
    href: String,
    /// The title matched, not only the summary or body.
    title_match: bool,
    /// The matching passage, matches between `search::MATCH_START`/`MATCH_END`.
    snippet: Option<String>,
    /// Where it sits, as a reader would say it: "Wiki · Rust", "Series · Parsers".
    location: String,
}

#[derive(Serialize)]
pub struct CodeItem {
    slug: String,
    title: String,
    href: String,
    language: String,
    filename: Option<String>,
    line: usize,
    text: String,
}

#[derive(Serialize)]
pub struct MeaningItem {
    slug: String,
    passage: String,
}

/// The server's three tiers, each ranked; the palette fuses them with its type-ahead.
#[derive(Serialize)]
pub struct SearchOut {
    text: Vec<TextItem>,
    code: Vec<CodeItem>,
    /// `None` when meaning search isn't available (no embedding provider, or this
    /// reader has used their share for the minute).
    meaning: Option<Vec<MeaningItem>>,
    /// `text` holds close spellings, because nothing matched what was typed exactly.
    close_matches: bool,
}

/// The owner's search rules; a read that fails means searching as if none were set.
async fn search_settings(settings: &SharedSiteSettingsRepo) -> SearchSettings {
    site_blob::load::<SearchSettings>(settings)
        .await
        .unwrap_or_else(|_| {
            tracing::error!("could not load search settings, using the defaults");
            SearchSettings::default()
        })
}

pub async fn search(
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Query(query): Query<SearchQ>,
) -> Result<Json<SearchOut>, ApiError> {
    let typed = query.q.trim();
    let rules = search_settings(&settings).await;
    let wants_meaning = typed.chars().count() >= MEANING_MIN_CHARS
        && limiter
            .check(
                &format!("search-meaning:{}", client_ip(&headers)),
                MEANING_PER_MINUTE,
                Duration::from_secs(60),
            )
            .is_ok();
    let text = async {
        let exact = match prefix_tsquery_with(typed, |word| rules.synonyms_of(word)) {
            Some(tsquery) => search::full_text(&pool, &tsquery).await?,
            None => Vec::new(),
        };
        match fuzzy_phrase(typed) {
            Some(phrase) if exact.is_empty() => {
                Ok((search::close_matches(&pool, &phrase).await?, true))
            }
            _ => Ok((exact, false)),
        }
    };
    let code = async {
        if typed.is_empty() {
            Ok(Vec::new())
        } else {
            search::code(&pool, typed).await
        }
    };
    let meaning = async {
        if wants_meaning {
            search::meaning(&pool, typed).await
        } else {
            None
        }
    };
    let (text, code, meaning): (Result<(Vec<search::TextHit>, bool), ApiError>, _, _) =
        tokio::join!(text, code, meaning);
    let (text, close_matches) = text?;
    let mut text: Vec<search::TextHit> = text
        .into_iter()
        .filter(|hit| rules.searches(&hit.kind))
        .collect();
    // A pinned page comes first for exactly its query, whatever the scope: the owner asked for it.
    let pinned = rules.pinned_for(typed);
    if !pinned.is_empty() {
        let mut pinned_hits = search::by_slugs(&pool, &pinned).await?;
        text.retain(|hit| !pinned_hits.iter().any(|pin| pin.slug == hit.slug));
        pinned_hits.append(&mut text);
        text = pinned_hits;
    }
    let left_out = rules.left_out_kinds();
    let meaning = match meaning {
        Some(hits) if !left_out.is_empty() => {
            let slugs: Vec<String> = hits.iter().map(|hit| hit.slug.clone()).collect();
            let kept = search::slugs_in_scope(&pool, &slugs, &left_out).await?;
            Some(
                hits.into_iter()
                    .filter(|hit| kept.contains(&hit.slug))
                    .collect(),
            )
        }
        other => other,
    };

    Ok(Json(SearchOut {
        text: text.into_iter().filter_map(text_item).collect(),
        close_matches,
        code: code?
            .into_iter()
            .filter(|hit| rules.searches(hit.kind.as_str()))
            .filter_map(|hit| {
                Some(CodeItem {
                    href: public_path(hit.kind, &hit.slug, &hit.metadata)?,
                    slug: hit.slug,
                    title: hit.title,
                    language: hit.language,
                    filename: hit.filename,
                    line: hit.line,
                    text: hit.text,
                })
            })
            .collect(),
        meaning: meaning.map(|hits| {
            hits.into_iter()
                .map(|hit| MeaningItem {
                    slug: hit.slug,
                    passage: hit.passage,
                })
                .collect()
        }),
    }))
}

fn text_item(hit: search::TextHit) -> Option<TextItem> {
    let kind = Kind::parse(&hit.kind)?;
    Some(TextItem {
        href: public_path(kind, &hit.slug, &hit.metadata)?,
        location: location_of(kind, &hit.metadata, hit.series_name.as_deref()),
        kind: hit.kind,
        slug: hit.slug,
        title: hit.title,
        summary: hit.summary.map(plain_summary),
        reading_min: hit.reading_min,
        date: hit.published_at.map(|t| t.date().to_string()),
        metadata: for_readers(hit.metadata),
        title_match: hit.title_match,
        snippet: hit.snippet,
    })
}

/// Where a document sits in the corpus, as the reader would say it.
fn location_of(kind: Kind, metadata: &JsonValue, series: Option<&str>) -> String {
    let wiki_book = metadata
        .get("wiki")
        .and_then(|wiki| wiki.get("book"))
        .and_then(JsonValue::as_str);
    if let Some(book) = wiki_book {
        return format!("Wiki · {book}");
    }
    if let Some(series) = series {
        return format!("Series · {series}");
    }
    match kind {
        Kind::Post => "Article",
        Kind::Page => "Page",
        Kind::Wiki => "Wiki",
        Kind::Til => "TIL",
    }
    .to_owned()
}

#[derive(Serialize)]
struct IndexDocument {
    slug: String,
    kind: String,
    href: String,
    title: String,
    summary: Option<String>,
    reading_min: i32,
    date: Option<String>,
    topic: Option<String>,
    tags: Vec<String>,
    series: Option<String>,
    /// Text of the page's `h2`/`h3` headings, so a typeahead can find a section by name.
    headings: Vec<String>,
}

#[derive(Serialize)]
pub struct SearchIndex {
    documents: Vec<IndexDocument>,
    code_blocks: i64,
}

/// What the ⌘K type-ahead searches in the browser: every published document's
/// title, tags and summary. Small (a few hundred entries), so it is sent whole; the route's
/// `revalidate::always` layer lets the browser check it with an ETag, and a publish changes the body and so the tag.
pub async fn index(
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SearchIndex>, ApiError> {
    let rules = search_settings(&settings).await;
    let (entries, code_blocks) = search::index(&pool).await?;
    let entries: Vec<_> = entries
        .into_iter()
        .filter(|entry| rules.searches(&entry.kind))
        .collect();
    // Parsing every page's HTML is CPU work; keep it off the async workers.
    let documents = tokio::task::spawn_blocking(move || index_documents(entries))
        .await
        .map_err(|_| ApiError::Internal)?;
    Ok(Json(SearchIndex {
        documents,
        code_blocks,
    }))
}

/// The index's documents; a page of another kind or without a public address is left out.
fn index_documents(entries: Vec<search::IndexEntry>) -> Vec<IndexDocument> {
    entries
        .into_iter()
        .filter_map(|entry| {
            let kind = Kind::parse(&entry.kind)?;
            let text_list = |key: &str| -> Vec<String> {
                entry
                    .metadata
                    .get(key)
                    .and_then(|v| v.as_array())
                    .map_or_else(Vec::new, |items| {
                        items
                            .iter()
                            .filter_map(|v| v.as_str().map(str::to_owned))
                            .collect()
                    })
            };
            Some(IndexDocument {
                href: public_path(kind, &entry.slug, &entry.metadata)?,
                topic: entry
                    .metadata
                    .get("topic")
                    .and_then(|v| v.as_str())
                    .map(str::to_owned),
                tags: text_list("tags"),
                kind: entry.kind,
                slug: entry.slug,
                title: entry.title,
                summary: entry.summary.map(plain_summary),
                reading_min: entry.reading_min,
                date: entry.published_at.map(|t| t.date().to_string()),
                series: entry.series_name,
                headings: crate::infra::outline::headings(&entry.body_html)
                    .into_iter()
                    .map(|heading| heading.text)
                    .collect(),
            })
        })
        .collect()
}

#[derive(Deserialize)]
pub struct SuggestQ {
    path: String,
}

#[derive(Serialize)]
pub struct Suggestion {
    title: String,
    href: String,
    /// Shown beside the title: "98% match".
    match_percent: u8,
}

/// "Did you mean" for the 404 page: published documents resembling the address.
pub async fn suggest(
    State(pool): State<PgPool>,
    Query(query): Query<SuggestQ>,
) -> Result<Json<Vec<Suggestion>>, ApiError> {
    let Some(guess) = guess_from_path(&query.path) else {
        return Ok(Json(Vec::new()));
    };
    let suggestions = search::similar_to(&pool, &guess, SUGGESTIONS)
        .await?
        .into_iter()
        .filter_map(|hit| {
            let kind = Kind::parse(&hit.kind)?;
            Some(Suggestion {
                href: public_path(kind, &hit.slug, &hit.metadata)?,
                title: hit.title,
                match_percent: (hit.score * 100.0).round() as u8,
            })
        })
        .collect();
    Ok(Json(suggestions))
}

/// Longest topic suggestion kept; a search box can hold a pasted paragraph.
const SUGGESTION_MAX_CHARS: usize = 120;
/// One reader's suggestions per minute, so the table can't be filled from one address.
const SUGGESTIONS_PER_MINUTE: usize = 5;

#[derive(Deserialize)]
pub struct SuggestTopicReq {
    query: String,
}

/// "Suggest it as a topic": a search that found nothing, recorded for the owner. The first ask
/// of a wording rings the bell; repeats only raise its count.
pub async fn suggest_topic(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(body): Json<SuggestTopicReq>,
) -> Result<StatusCode, ApiError> {
    limiter
        .check(
            &format!("suggest-topic:{}", client_ip(&headers)),
            SUGGESTIONS_PER_MINUTE,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let query: String = body.query.split_whitespace().collect::<Vec<_>>().join(" ");
    if query.chars().count() < 2 || query.chars().count() > SUGGESTION_MAX_CHARS {
        return Err(ApiError::BadRequest(
            "suggest a topic of a few words".to_owned(),
        ));
    }
    let first_time: bool = sqlx::query_scalar(
        "insert into search_suggestions (query_key, query) values ($1, $2) \
         on conflict (query_key) do update \
           set asked = search_suggestions.asked + 1, last_asked = now() \
         returning asked = 1",
    )
    .bind(query.to_lowercase())
    .bind(&query)
    .fetch_one(&pool)
    .await
    .map_err(crate::error::AppError::from)?;
    if first_time {
        let notified = insert_notification(
            &PgNotificationRepository::new(pool),
            &hub,
            "topic_suggestion",
            "A reader asked for a topic",
            &format!("\"{query}\""),
            None,
            None,
        )
        .await;
        if let Err(err) = notified {
            tracing::warn!("could not record the topic-suggestion notification: {err}");
        }
    }
    Ok(StatusCode::NO_CONTENT)
}
