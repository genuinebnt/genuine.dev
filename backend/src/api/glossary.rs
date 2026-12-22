//! The glossary: a public A–Z list for the page and the hovercards, and the owner's CRUD.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::collections::HashMap;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::app::ports::ContentRepository;
use crate::domain::{
    Excerpt, GlossaryEntry, Kind, excerpt, find_standalone, fold_case, metadata_topic,
};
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
) -> Result<Json<HashMap<Uuid, Vec<Appearance>>>, ApiError> {
    let terms = PgGlossary::new(pool).list().await?;
    let mut posts = content.list_published_by_kind(Kind::Post.as_str()).await?;
    posts.sort_by_key(|post| std::cmp::Reverse(post.published_at()));
    let posts: Vec<_> = posts
        .into_iter()
        .map(|post| {
            let folded = fold_case(&post.body_markdown);
            let paragraphs = reader_paragraphs(&post.body_html);
            (post, folded, paragraphs)
        })
        .collect();
    let found = terms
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
                        .find_map(|paragraph| excerpt(paragraph, &entry.term))
                        .map(ExcerptOut::from),
                })
                .collect();
            (entry.id, uses)
        })
        .collect();
    Ok(Json(found))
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
