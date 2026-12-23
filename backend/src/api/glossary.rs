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
use std::sync::Arc;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::app::ports::ContentRepository;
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
    used_in: usize,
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
pub async fn list(
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    State(kept): State<KeptGlossary>,
) -> Result<Response, ApiError> {
    Ok(json(kept.now(pool, &content).await?.terms.clone()))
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
    State(kept): State<KeptGlossary>,
) -> Result<Response, ApiError> {
    Ok(json(kept.now(pool, &content).await?.appearances.clone()))
}

fn json(body: Bytes) -> Response {
    ([(header::CONTENT_TYPE, "application/json")], body).into_response()
}

/// Both public answers, written out.
struct GlossaryAnswers {
    terms: Bytes,
    appearances: Bytes,
}

/// The public answers for the terms and posts as they are now. Every post asks for the terms, and looking for each of them in every
/// post keeps a core busy for a tenth of a second or more, while neither changes often.
#[derive(Clone)]
pub struct KeptGlossary(Cache<u64, Arc<GlossaryAnswers>>);

impl Default for KeptGlossary {
    fn default() -> Self {
        // One is enough: an answer for terms or posts that have changed since is never asked for again.
        Self(Cache::new(1))
    }
}

impl KeptGlossary {
    /// Readers who ask while it is being made wait for that one.
    async fn now(
        &self,
        pool: PgPool,
        content: &SharedContentRepo,
    ) -> Result<Arc<GlossaryAnswers>, AppError> {
        let terms = PgGlossary::new(pool).list().await?;
        let posts = content.list_published_posts().await?;
        let mut version = DefaultHasher::new();
        terms.hash(&mut version);
        for post in posts.iter() {
            stamp(post).hash(&mut version);
        }
        let made = async {
            let answers = cpu::run(move || answers(terms, &posts)).await?;
            Ok::<_, AppError>(Arc::new(answers.map_err(std::io::Error::other)?))
        };
        self.0
            .try_get_with(version.finish(), made)
            .await
            .map_err(|error| AppError::Busy(error.to_string()))
    }
}

/// Changes whenever what the answers say of a post does. A rename and a tag clean-up leave `updated_at` as it was.
fn stamp(post: &Document) -> impl Hash {
    (
        post.slug.clone(),
        post.title.clone(),
        metadata_topic(&post.metadata),
        post.published_at(),
        post.updated_at,
        post.body_markdown.len(),
    )
}

fn answers(terms: Vec<StoredTerm>, posts: &[Document]) -> serde_json::Result<GlossaryAnswers> {
    let uses = uses_of(&terms, posts);
    let terms: Vec<TermOut> = terms
        .into_iter()
        .map(|entry| TermOut {
            used_in: uses[&entry.id].len(),
            id: entry.id,
            term: entry.term,
            definition: entry.definition,
        })
        .collect();
    Ok(GlossaryAnswers {
        terms: serde_json::to_vec(&terms)?.into(),
        appearances: serde_json::to_vec(&uses)?.into(),
    })
}

fn uses_of(terms: &[StoredTerm], posts: &[Document]) -> HashMap<Uuid, Vec<Appearance>> {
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
        .iter()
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

#[cfg(test)]
mod tests {
    use serde_json::json;
    use time::OffsetDateTime;

    use super::*;
    use crate::domain::{Kind, Lifecycle};

    fn post(slug: &str, body: &str) -> Document {
        Document {
            id: Uuid::nil(),
            slug: slug.to_owned(),
            kind: Kind::Post,
            title: slug.to_owned(),
            summary: None,
            body_markdown: body.to_owned(),
            body_html: format!("<p>{body}</p>"),
            reading_min: 1,
            lifecycle: Lifecycle::Published {
                at: OffsetDateTime::UNIX_EPOCH,
            },
            cover_image: None,
            series: None,
            metadata: json!({}),
            updated_at: OffsetDateTime::UNIX_EPOCH,
        }
    }

    fn term(id: u128, term: &str) -> StoredTerm {
        StoredTerm {
            id: Uuid::from_u128(id),
            term: term.to_owned(),
            definition: "What it is.".to_owned(),
        }
    }

    #[test]
    fn a_term_counts_the_posts_where_it_stands_alone_whatever_its_case() {
        let posts = [
            post("uses-both", "A Lock-Free queue, and C++ too."),
            post("inside-a-word", "a lock-freedom story"),
        ];

        let answers = answers(vec![term(1, "C++"), term(2, "lock-free")], &posts).unwrap();

        let terms: serde_json::Value = serde_json::from_slice(&answers.terms).unwrap();
        assert_eq!(terms[0]["used_in"], 1);
        assert_eq!(terms[1]["used_in"], 1);
        let uses: serde_json::Value = serde_json::from_slice(&answers.appearances).unwrap();
        let lock_free = &uses[Uuid::from_u128(2).to_string()][0];
        assert_eq!(lock_free["slug"], "uses-both");
        assert_eq!(lock_free["excerpt"]["matched"], "Lock-Free");
    }
}
