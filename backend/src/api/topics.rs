//! The topic record: a public read (every page colours its topics) and the
//! owner's whole-list write from Settings → Topics. Also the tag cleanup behind
//! Settings → Tags, since tags and topics are the two ways posts are grouped.

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::domain::{
    TagNote, TagRewrite, TagState, TagUse, Topic, near_duplicate_groups, parse_tag,
    parse_tag_description, validate_topics,
};
use crate::infra::cache::SharedContentRepo;
use crate::infra::restored::Restored;
use crate::infra::topics::{PgTagRepository, PgTopicRepository};

pub async fn list(State(pool): State<PgPool>) -> Result<Json<Vec<Topic>>, ApiError> {
    Ok(Json(PgTopicRepository::new(pool).list().await?))
}

/// The topic list as the Settings page sends it, or wrapped with a journal note: an array has no room for one, so the
/// assistant sends `{ "items": [...], "journal": {...} }`.
#[derive(Deserialize)]
#[serde(untagged)]
pub enum TopicsIn {
    Plain(Vec<Topic>),
    Noted {
        items: Vec<Topic>,
        #[serde(default)]
        journal: Option<JournalNote>,
    },
}

/// Replaces the whole topic list.
pub async fn replace_all(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(input): Json<TopicsIn>,
) -> Result<StatusCode, ApiError> {
    let (topics, journal) = match input {
        TopicsIn::Plain(topics) => (topics, None),
        TopicsIn::Noted { items, journal } => (items, journal),
    };
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    validate_topics(&topics)?;
    PgTopicRepository::new(pool)
        .replace_all(&topics, note.as_ref())
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
pub struct AliasOut {
    alias: String,
    tag: String,
}

/// Old tag spellings and the tag each now means, so an old tag link can land on the right page.
pub async fn tag_aliases(State(pool): State<PgPool>) -> Result<Json<Vec<AliasOut>>, ApiError> {
    let aliases = PgTagRepository::new(pool).aliases().await?;
    Ok(Json(
        aliases
            .into_iter()
            .map(|(alias, tag)| AliasOut { alias, tag })
            .collect(),
    ))
}

/// The sentence readers see for each tag that has one, so the Articles page can show it under a tag filter.
pub async fn tag_descriptions(State(pool): State<PgPool>) -> Result<Json<Vec<TagNote>>, ApiError> {
    Ok(Json(PgTagRepository::new(pool).descriptions().await?))
}

#[derive(Deserialize)]
pub struct TagDescriptionIn {
    tag: String,
    description: String,
}

/// Sets or clears one tag's description. A proposal from "Edit with AI" is only a proposal: this is
/// the write, after the owner pressed Save.
pub async fn put_tag_description(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(input): Json<TagDescriptionIn>,
) -> Result<StatusCode, ApiError> {
    let tag = parse_tag(&input.tag)?;
    let description = parse_tag_description(&input.description)?;
    PgTagRepository::new(pool)
        .set_description(&tag, &description)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
pub struct TagOverview {
    tags: Vec<TagUse>,
    /// The description of each tag that has one.
    descriptions: Vec<TagNote>,
    /// Tags that look like one tag spelled differently, most-used first in each group.
    near_duplicates: Vec<Vec<TagUse>>,
    aliases: Vec<AliasOut>,
}

pub async fn overview(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<TagOverview>, ApiError> {
    let repo = PgTagRepository::new(pool);
    let tags = repo.usage().await?;
    let descriptions = repo.descriptions().await?;
    let near_duplicates = near_duplicate_groups(&tags);
    let aliases = repo
        .aliases()
        .await?
        .into_iter()
        .map(|(alias, tag)| AliasOut { alias, tag })
        .collect();
    Ok(Json(TagOverview {
        tags,
        descriptions,
        near_duplicates,
        aliases,
    }))
}

/// One cleanup: fold `from` into `into` (a merge, or a rename when `from` is one tag), or
/// delete `from` when `into` is absent.
#[derive(Deserialize)]
pub struct TagChangeIn {
    from: Vec<String>,
    #[serde(default)]
    into: Option<String>,
}

struct TagChange {
    from: Vec<String>,
    into: Option<String>,
}

impl TryFrom<TagChangeIn> for TagChange {
    type Error = ApiError;

    fn try_from(input: TagChangeIn) -> Result<Self, ApiError> {
        let into = input.into.as_deref().map(parse_tag).transpose()?;
        let mut from = input
            .from
            .iter()
            .map(|tag| parse_tag(tag))
            .collect::<Result<Vec<_>, _>>()?;
        // Merging into a tag that is also listed keeps that tag as it is.
        from.retain(|tag| Some(tag) != into.as_ref());
        from.sort();
        from.dedup();
        if from.is_empty() {
            return Err(ApiError::BadRequest("pick a tag to change".to_owned()));
        }
        Ok(TagChange { from, into })
    }
}

#[derive(Serialize)]
pub struct AffectedDocument {
    slug: String,
    title: String,
    status: String,
}

#[derive(Serialize)]
pub struct TagPreview {
    documents: Vec<AffectedDocument>,
}

/// The documents a cleanup would change, before the owner commits to it.
pub async fn preview(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(input): Json<TagChangeIn>,
) -> Result<Json<TagPreview>, ApiError> {
    let change = TagChange::try_from(input)?;
    let documents = PgTagRepository::new(pool)
        .carrying(&change.from)
        .await?
        .into_iter()
        .map(|doc| AffectedDocument {
            slug: doc.slug,
            title: doc.title,
            status: doc.status,
        })
        .collect();
    Ok(Json(TagPreview { documents }))
}

/// What the cleanup changed, with the tag data before and after it so it can be taken back with [`restore`].
pub async fn apply(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    headers: HeaderMap,
    Json(input): Json<Noted<TagChangeIn>>,
) -> Result<Json<TagRewrite>, ApiError> {
    let (note, _) = JournalNote::resolve(input.journal, &headers)?;
    let change = TagChange::try_from(input.body)?;
    let rewrite = PgTagRepository::new(pool)
        .rewrite(&change.from, change.into.as_deref(), note.as_ref())
        .await?;
    content_repo.invalidate_all().await;
    Ok(Json(rewrite))
}

/// A cleanup taken back: the tag data must still be exactly `expect` (what the cleanup left), and becomes `set`.
#[derive(Deserialize)]
pub struct TagRestoreIn {
    expect: TagState,
    set: TagState,
}

#[derive(Serialize)]
pub struct TagRestored {
    restored: usize,
}

pub async fn restore(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    headers: HeaderMap,
    Json(input): Json<Noted<TagRestoreIn>>,
) -> Result<Json<TagRestored>, ApiError> {
    let (note, _) = JournalNote::resolve(input.journal, &headers)?;
    let TagRestoreIn { expect, set } = input.body;
    match PgTagRepository::new(pool)
        .restore(&expect, &set, note.as_ref())
        .await?
    {
        Restored::Done => {
            content_repo.invalidate_all().await;
            Ok(Json(TagRestored {
                restored: set.documents.len(),
            }))
        }
        Restored::Changed(reason) => Err(ApiError::Conflict(reason)),
    }
}
