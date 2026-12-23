//! The glossary: a public A–Z list for the page and the hovercards, and the owner's CRUD.

use axum::Json;
use axum::body::Bytes;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use moka::future::Cache;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::cell::LazyCell;
use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::app::ports::{ContentRepository, Listing};
use crate::cpu;
use crate::domain::{
    Document, Excerpt, GlossaryEntry, excerpt, find_standalone, fold_case, metadata_topic,
};
use crate::error::AppError;
use crate::infra::cache::SharedContentRepo;
use crate::infra::glossary::{PgGlossary, StoredTerm};
use crate::infra::search_text::reader_paragraphs;

#[derive(Serialize)]
pub struct TermOut {
    id: Uuid,
    term: String,
    definition: String,
    used_in: i64,
}

impl From<StoredTerm> for TermOut {
    fn from(stored: StoredTerm) -> Self {
        Self {
            id: stored.id,
            term: stored.term,
            definition: stored.definition,
            used_in: stored.used_in,
        }
    }
}

#[derive(Deserialize)]
pub struct TermIn {
    term: String,
    definition: String,
    /// The new term's id, for a caller that must name it before the answer (the assistant's journal row). Add only.
    #[serde(default)]
    id: Option<Uuid>,
}

/// Every term A to Z, with how many published posts use it.
pub async fn list(State(pool): State<PgPool>) -> Result<Json<Vec<TermOut>>, ApiError> {
    let terms = PgGlossary::new(pool).list().await?;
    Ok(Json(terms.into_iter().map(TermOut::from).collect()))
}

/// A published post that uses a term, with the first sentence that does.
#[derive(Serialize)]
pub struct Appearance {
    slug: String,
    title: String,
    topic: String,
    /// `None` when the term only shows in code, a heading or a table.
    excerpt: Option<ExcerptOut>,
}

#[derive(Serialize)]
pub struct ExcerptOut {
    before: String,
    matched: String,
    after: String,
}

impl From<Excerpt> for ExcerptOut {
    fn from(found: Excerpt) -> Self {
        Self {
            before: found.before,
            matched: found.matched,
            after: found.after,
        }
    }
}

/// For the A–Z page: which posts use each term, newest first. Kept out of [`list`], which every
/// post loads for its hovercards.
pub async fn appearances(
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    State(kept): State<KeptAppearances>,
) -> Result<Response, ApiError> {
    let terms = PgGlossary::new(pool).list().await?;
    let posts = content.list_published_posts().await?;
    let json = kept.of(terms, posts).await?;
    Ok(([(header::CONTENT_TYPE, "application/json")], json).into_response())
}

/// The answer for the terms and posts as they are now. Looking for every term in every post takes a tenth of a second of one core
/// or more, a visitor can ask for it, and neither changes often.
#[derive(Clone)]
pub struct KeptAppearances(Cache<u64, Bytes>);

impl Default for KeptAppearances {
    fn default() -> Self {
        // One is enough: an answer for terms or posts that have changed since is never asked for again.
        Self(Cache::new(1))
    }
}

impl KeptAppearances {
    /// Readers who ask while it is being made wait for that one.
    async fn of(&self, terms: Vec<StoredTerm>, posts: Listing) -> Result<Bytes, AppError> {
        let mut version = DefaultHasher::new();
        for entry in &terms {
            (entry.id, &entry.term).hash(&mut version);
        }
        for post in posts.iter() {
            (&post.slug, post.updated_at).hash(&mut version);
        }
        let made = async {
            let found = cpu::run(move || uses_of(terms, &posts)).await?;
            let json = serde_json::to_vec(&found).map_err(std::io::Error::other)?;
            Ok::<_, AppError>(Bytes::from(json))
        };
        self.0
            .try_get_with(version.finish(), made)
            .await
            .map_err(|error| AppError::Busy(error.to_string()))
    }
}

fn uses_of(terms: Vec<StoredTerm>, posts: &[Document]) -> HashMap<Uuid, Vec<Appearance>> {
    let mut posts: Vec<_> = posts
        .iter()
        .map(|post| {
            let folded = fold_case(&post.body_markdown);
            // A page is only taken apart when a term is in it.
            let paragraphs = LazyCell::new(|| {
                reader_paragraphs(&post.body_html)
                    .into_iter()
                    .map(|text| (fold_case(&text), text))
                    .collect::<Vec<_>>()
            });
            (post, folded, paragraphs)
        })
        .collect();
    posts.sort_by_key(|(post, ..)| std::cmp::Reverse(post.published_at()));
    terms
        .into_iter()
        .map(|entry| {
            let folded_term = fold_case(&entry.term);
            let uses = posts
                .iter()
                .filter(|(_, markdown, _)| find_standalone(markdown, &folded_term).is_some())
                .map(|(post, _, paragraphs)| Appearance {
                    slug: post.slug.clone(),
                    title: post.title.clone(),
                    topic: metadata_topic(&post.metadata),
                    excerpt: paragraphs
                        .iter()
                        .find(|(folded, _)| find_standalone(folded, &folded_term).is_some())
                        .and_then(|(_, text)| excerpt(text, &entry.term))
                        .map(ExcerptOut::from),
                })
                .collect();
            (entry.id, uses)
        })
        .collect()
}

pub async fn add(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted { body: req, journal }): Json<Noted<TermIn>>,
) -> Result<(StatusCode, Json<Uuid>), ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let entry = GlossaryEntry::parse(&req.term, &req.definition)?;
    let id = PgGlossary::new(pool)
        .add(&entry, req.id, note.as_ref())
        .await?;
    Ok((StatusCode::CREATED, Json(id)))
}

pub async fn update(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    Json(Noted { body: req, journal }): Json<Noted<TermIn>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let entry = GlossaryEntry::parse(&req.term, &req.definition)?;
    if PgGlossary::new(pool)
        .update(id, &entry, note.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if PgGlossary::new(pool).remove(id, note.as_ref()).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
