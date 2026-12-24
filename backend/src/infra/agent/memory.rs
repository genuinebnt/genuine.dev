//! The assistant's durable memory (docs/AGENT-PLAN.md §5, §54): what the owner asked it to keep in mind. Plain `sqlx` over
//! migration 0083's table. Recall is by scope first, then by two rankings of what is left, fused: the words the question
//! shares with a memory, and (when an embedding provider is configured) how close its meaning is (migration 0106).

use std::time::{Duration, Instant};

use pgvector::Vector;
use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::journal::commit_noted;
use super::memory_scope::Scope;
use crate::app::ports::{ChangeNote, EmbeddingProvider};
use crate::domain::retrieval::fuse;
use crate::error::AppError;
use crate::infra::ai::embeddings;
use crate::infra::ai_usage::{Call, CallKind};

/// The longest a memory may be: a note to keep in mind, not a document.
pub const MAX_BODY_CHARS: usize = 500;
/// Memories at or under this many are all shown to the assistant; past it only the always-on ones and the best matches.
const SHOW_ALL_UP_TO: usize = 6;

/// How long a question waits for its vector. The owner is looking at an empty answer meanwhile, and recall by words is ready
/// at once.
const EMBED_WITHIN: Duration = Duration::from_millis(1_500);

const RECALL_LIMIT: i64 = 8;
/// How many nearest memories by meaning are put into the fusion.
const NEAREST: i64 = 12;
/// A memory this much less alike than the question (cosine similarity) is not a match by meaning. Not yet measured against
/// the owner's real memories: kept loose on purpose, since the fusion and the budget bound what is shown anyway.
const MIN_SIMILARITY: f64 = 0.45;
/// Memories embedded in one call.
const EMBED_BATCH: i64 = 20;
/// What recall may add to a run's context, so memory can never crowd out the question.
pub(super) const RECALL_CHAR_BUDGET: usize = 1_500;

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Memory {
    pub id: Uuid,
    pub body: String,
    pub scope: String,
    pub scope_ref: Option<String>,
    pub state: String,
    pub always: bool,
    pub uses: i32,
    #[serde(with = "time::serde::rfc3339::option")]
    pub last_used_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub trashed_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    /// Where a proposed note came from, in words (a quote of the owner's message or post).
    pub origin: Option<String>,
}

impl Memory {
    /// Whether the note is shown whatever the question is: pinned, or about the very thing that is open (a recall sees no
    /// other scoped note).
    fn stands(&self) -> bool {
        self.always || self.scope != "global"
    }

    /// What the note is about.
    pub fn about(&self) -> Option<Scope> {
        Scope::from_stored(&self.scope, self.scope_ref.as_deref())
    }
}

/// Which memories a recall may see at all: approved, not in the Trash, and global or of a scope the caller named (`$1` kinds,
/// `$2` references). Every query of a recall includes it, so no ranking can reach a memory of another document.
const SCOPED: &str = "state = 'approved' and trashed_at is null
    and (scope = 'global' or exists (
        select 1 from unnest($1::text[], $2::text[]) as s(kind, reference)
        where s.kind = agent_memories.scope and s.reference = agent_memories.scope_ref))";

pub(super) const COLUMNS: &str =
    "id, body, scope, scope_ref, state, always, uses, last_used_at, trashed_at, created_at, origin";

/// Why a memory could not be kept.
#[derive(Debug, PartialEq, Eq)]
pub enum Refused {
    Empty,
    TooLong,
}

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Empty => f.write_str("a memory must not be empty"),
            Self::TooLong => write!(f, "a memory must be at most {MAX_BODY_CHARS} characters"),
        }
    }
}

/// The text to keep: trimmed, one line of whitespace between words, within the limit.
pub fn clean(body: &str) -> Result<String, Refused> {
    let text = body.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.is_empty() {
        return Err(Refused::Empty);
    }
    if text.chars().count() > MAX_BODY_CHARS {
        return Err(Refused::TooLong);
    }
    Ok(text)
}

/// What keeping a memory did.
#[derive(Debug, PartialEq, Eq)]
pub enum Kept {
    New(Uuid),
    /// The same words were already remembered.
    Already(Uuid),
}

/// Keeps an approved memory for every conversation. See `keep_for`.
pub async fn keep(
    pool: &PgPool,
    body: &str,
    always: bool,
    source_run: Option<Uuid>,
) -> Result<Result<Kept, Refused>, AppError> {
    keep_for(pool, &Scope::Everywhere, body, always, source_run).await
}

/// Keeps an approved memory about `scope`. The same words (ignoring case) are not kept twice for one scope.
pub async fn keep_for(
    pool: &PgPool,
    scope: &Scope,
    body: &str,
    always: bool,
    source_run: Option<Uuid>,
) -> Result<Result<Kept, Refused>, AppError> {
    keep_noted(pool, scope, body, always, source_run, |_, _| None).await
}

/// `keep_for` that also writes the assistant's journal row in the same transaction: `note` is given the new memory's id and
/// its words as they are kept, and is not asked when nothing new is kept.
pub async fn keep_noted(
    pool: &PgPool,
    scope: &Scope,
    body: &str,
    always: bool,
    source_run: Option<Uuid>,
    note: impl FnOnce(Uuid, &str) -> Option<ChangeNote>,
) -> Result<Result<Kept, Refused>, AppError> {
    let text = match clean(body) {
        Ok(text) => text,
        Err(refusal) => return Ok(Err(refusal)),
    };
    let existing: Option<Uuid> = sqlx::query_scalar(
        "select id from agent_memories
         where lower(body) = lower($1) and scope = $2 and scope_ref is not distinct from $3
           and state = 'approved' and trashed_at is null",
    )
    .bind(&text)
    .bind(scope.kind())
    .bind(scope.reference())
    .fetch_optional(pool)
    .await?;
    if let Some(id) = existing {
        return Ok(Ok(Kept::Already(id)));
    }
    let id = Uuid::now_v7();
    let mut tx = pool.begin().await?;
    sqlx::query(
        "insert into agent_memories (id, body, always, source_run, scope, scope_ref) values ($1, $2, $3, $4, $5, $6)",
    )
    .bind(id)
    .bind(&text)
    .bind(always)
    .bind(source_run)
    .bind(scope.kind())
    .bind(scope.reference())
    .execute(&mut *tx)
    .await?;
    commit_noted(tx, note(id, &text).as_ref()).await?;
    Ok(Ok(Kept::New(id)))
}

/// One memory by id, trashed or not; `None` when there is none.
pub async fn get(pool: &PgPool, id: Uuid) -> Result<Option<Memory>, AppError> {
    let sql = format!("select {COLUMNS} from agent_memories where id = $1");
    Ok(sqlx::query_as(sqlx::AssertSqlSafe(sql))
        .bind(id)
        .fetch_optional(pool)
        .await?)
}

/// Escapes `%`, `_` and `\` so a search for them finds them.
fn like_pattern(query: &str) -> String {
    let mut out = String::from("%");
    for c in query.chars() {
        if matches!(c, '%' | '_' | '\\') {
            out.push('\\');
        }
        out.push(c);
    }
    out.push('%');
    out
}

/// The owner's list: pinned first, then newest. `trashed` shows the Trash instead. A rejected proposal is not listed: it is
/// kept only so it is never proposed or recalled again.
pub async fn list(
    pool: &PgPool,
    query: Option<&str>,
    trashed: bool,
) -> Result<Vec<Memory>, AppError> {
    let pattern = query
        .map(str::trim)
        .filter(|q| !q.is_empty())
        .map(like_pattern);
    let sql = format!(
        "select {COLUMNS} from agent_memories
         where (trashed_at is not null) = $1 and state <> 'rejected' and ($2::text is null or body ilike $2)
         order by always desc, created_at desc limit 500"
    );
    Ok(sqlx::query_as(sqlx::AssertSqlSafe(sql))
        .bind(trashed)
        .bind(pattern)
        .fetch_all(pool)
        .await?)
}

/// What may change about a memory.
#[derive(Debug, Default)]
pub struct Patch {
    pub body: Option<String>,
    pub always: Option<bool>,
    pub trashed: Option<bool>,
    /// Decides a proposed memory: `approved` lets it be recalled, `rejected` keeps it from ever being.
    pub decision: Option<Decision>,
}

/// What the owner decides about a memory the assistant proposed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    Approved,
    Rejected,
}

impl Decision {
    fn state(self) -> &'static str {
        match self {
            Self::Approved => "approved",
            Self::Rejected => "rejected",
        }
    }
}

/// Applies `patch`; false when there is no such memory. An edited body goes through the same checks as a new one.
pub async fn update(
    pool: &PgPool,
    id: Uuid,
    patch: Patch,
) -> Result<Result<bool, Refused>, AppError> {
    update_noted(pool, id, patch, None).await
}

/// `update` that also writes `note` (the assistant's journal row) in the same transaction.
pub async fn update_noted(
    pool: &PgPool,
    id: Uuid,
    patch: Patch,
    note: Option<&ChangeNote>,
) -> Result<Result<bool, Refused>, AppError> {
    let body = match patch.body.as_deref().map(clean).transpose() {
        Ok(body) => body,
        Err(refusal) => return Ok(Err(refusal)),
    };
    let mut tx = pool.begin().await?;
    let done = sqlx::query(
        "update agent_memories set
            body = coalesce($2, body),
            embedding = case when $2::text is null then embedding end,
            embedding_model = case when $2::text is null then embedding_model end,
            always = coalesce($3, always),
            state = coalesce($5, state),
            trashed_at = case when $4::boolean is null then trashed_at when $4 then coalesce(trashed_at, now()) else null end,
            updated_at = now()
         where id = $1",
    )
    .bind(id)
    .bind(body)
    .bind(patch.always)
    .bind(patch.trashed)
    .bind(patch.decision.map(Decision::state))
    .execute(&mut *tx)
    .await?;
    if done.rows_affected() == 0 {
        return Ok(Ok(false));
    }
    commit_noted(tx, note).await?;
    Ok(Ok(true))
}

/// The words of a question that can be matched against a memory: letters and digits, three or more, no repeats.
fn keywords(question: &str) -> Vec<String> {
    let mut words: Vec<String> = Vec::new();
    for word in question.split(|c: char| !c.is_alphanumeric()) {
        let word = word.to_lowercase();
        if word.chars().count() >= 3 && !words.contains(&word) {
            words.push(word);
        }
        if words.len() >= 12 {
            break;
        }
    }
    words
}

/// The question as a vector in the configured model's space, for `recall_by_meaning`.
pub struct Question {
    vector: Vec<f32>,
    model: String,
}

impl Question {
    pub fn new(vector: Vec<f32>, model: impl Into<String>) -> Self {
        Self {
            vector,
            model: model.into(),
        }
    }
}

/// What to show the assistant before `question`, by its words alone. See `recall_by_meaning`.
pub async fn recall(
    pool: &PgPool,
    question: &str,
    scopes: &[Scope],
) -> Result<Vec<Memory>, AppError> {
    recall_by_meaning(pool, question, scopes, None).await
}

/// What to show the assistant before `question`: with few memories, all of them; with many, the always-on ones, then the ones
/// kept for what is open (a note about this very post needs no other reason to be shown), then the best matches for the
/// question, by the words it shares with them and, when `by_meaning` is given, by how close their meaning
/// is, the two rankings fused. Only approved, un-trashed memories, global ones and those of a scope in `scopes`
/// (`memory_scope::scopes_of`); the scope is part of every query, so no ranking can reach another document's notes. Within a
/// character budget; each one shown counts as used.
pub async fn recall_by_meaning(
    pool: &PgPool,
    question: &str,
    scopes: &[Scope],
    by_meaning: Option<&Question>,
) -> Result<Vec<Memory>, AppError> {
    let (scope_kinds, scope_refs): (Vec<&str>, Vec<&str>) = scopes
        .iter()
        .filter_map(|scope| Some((scope.kind(), scope.reference()?)))
        .unzip();
    let all: Vec<Memory> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "select {COLUMNS} from agent_memories where {SCOPED} order by always desc, created_at desc"
    )))
    .bind(&scope_kinds)
    .bind(&scope_refs)
    .fetch_all(pool)
    .await?;

    let chosen: Vec<Memory> = if all.len() <= SHOW_ALL_UP_TO {
        all
    } else {
        let words = keywords(question);
        let mut matching: Vec<(usize, &Memory)> = all
            .iter()
            .filter(|m| !m.stands())
            .map(|m| {
                let body_words = keywords(&m.body);
                (words.iter().filter(|w| body_words.contains(w)).count(), m)
            })
            .filter(|(hits, _)| *hits > 0)
            .collect();
        matching.sort_by_key(|(hits, _)| std::cmp::Reverse(*hits));
        let by_words: Vec<Uuid> = matching.iter().map(|(_, m)| m.id).collect();
        let near = match by_meaning {
            Some(question) => nearest(pool, &scope_kinds, &scope_refs, question).await?,
            None => Vec::new(),
        };
        let mut picked: Vec<Memory> = all.iter().filter(|m| m.stands()).cloned().collect();
        picked.sort_by_key(|m| std::cmp::Reverse(m.always));
        for id in fuse(&[&by_words, &near]) {
            if let Some(memory) = all.iter().find(|m| m.id == id && !m.stands()) {
                picked.push(memory.clone());
            }
        }
        picked.truncate(usize::try_from(RECALL_LIMIT).unwrap_or(8));
        picked
    };

    let mut used = 0usize;
    let mut shown = Vec::new();
    for memory in chosen {
        used += memory.body.chars().count();
        if used > RECALL_CHAR_BUDGET && !shown.is_empty() {
            break;
        }
        shown.push(memory);
    }
    if !shown.is_empty() {
        let ids: Vec<Uuid> = shown.iter().map(|m| m.id).collect();
        sqlx::query(
            "update agent_memories set uses = uses + 1, last_used_at = now() where id = any($1)",
        )
        .bind(&ids)
        .execute(pool)
        .await?;
    }
    Ok(shown)
}

/// Notes that a run was shown, kept so the Memory page can say what each was recalled for.
pub async fn record_recall(pool: &PgPool, run: Uuid, shown: &[Memory]) -> Result<(), AppError> {
    if shown.is_empty() {
        return Ok(());
    }
    let ids: Vec<Uuid> = shown.iter().map(|m| m.id).collect();
    sqlx::query(
        "insert into agent_memory_recalls (run_id, memory_id)
         select $1, unnest($2::uuid[]) on conflict do nothing",
    )
    .bind(run)
    .bind(&ids)
    .execute(pool)
    .await?;
    Ok(())
}

/// A question a memory was shown for.
#[derive(Debug, Serialize, FromRow)]
pub struct Recalled {
    pub run_id: Uuid,
    /// What the owner asked in that run; none when the conversation was cleared.
    pub question: Option<String>,
    #[serde(with = "time::serde::rfc3339")]
    pub recalled_at: OffsetDateTime,
}

/// The latest runs `memory` was shown to, newest first.
pub async fn recalled_for(
    pool: &PgPool,
    memory: Uuid,
    limit: i64,
) -> Result<Vec<Recalled>, AppError> {
    Ok(sqlx::query_as(
        "select r.run_id, t.prompt as question, r.recalled_at
         from agent_memory_recalls r left join agent_thread_turns t on t.run_id = r.run_id
         where r.memory_id = $1 order by r.recalled_at desc limit $2",
    )
    .bind(memory)
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

/// Deletes recall rows older than `days`; the counts on the memories themselves stay.
pub async fn trim_recalls(pool: &PgPool, days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_memory_recalls where recalled_at < now() - make_interval(days => $1)",
    )
    .bind(days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// The visible memories closest in meaning to the question, nearest first: only those embedded with the question's model,
/// and only the ones that are alike enough.
async fn nearest(
    pool: &PgPool,
    scope_kinds: &[&str],
    scope_refs: &[&str],
    question: &Question,
) -> Result<Vec<Uuid>, AppError> {
    let sql = format!(
        "select id from agent_memories
         where {SCOPED} and not always and scope = 'global' and embedding_model = $3 and embedding is not null
           and 1 - (embedding <=> $4) >= $5
         order by embedding <=> $4 limit $6"
    );
    Ok(sqlx::query_scalar(sqlx::AssertSqlSafe(sql))
        .bind(scope_kinds)
        .bind(scope_refs)
        .bind(&question.model)
        .bind(Vector::from(question.vector.clone()))
        .bind(MIN_SIMILARITY)
        .bind(NEAREST)
        .fetch_all(pool)
        .await?)
}

/// Embeds the approved memories that have no vector from `model` yet, one batch of them. Returns how many it embedded.
pub async fn embed_pending<P: EmbeddingProvider>(
    pool: &PgPool,
    provider: &P,
    model: &str,
) -> Result<usize, AppError> {
    let pending: Vec<(Uuid, String)> = sqlx::query_as(
        "select id, body from agent_memories
         where state = 'approved' and trashed_at is null and embedding_model is distinct from $1
         order by created_at limit $2",
    )
    .bind(model)
    .bind(EMBED_BATCH)
    .fetch_all(pool)
    .await?;
    if pending.is_empty() {
        return Ok(0);
    }
    let embedded = provider
        .embed(pending.iter().map(|(_, body)| body.clone()).collect())
        .await?;
    let mut stored = 0;
    for ((id, body), vector) in pending.iter().zip(embedded.vectors) {
        // A memory edited while it was being embedded keeps no vector for words it no longer has.
        let done = sqlx::query(
            "update agent_memories set embedding = $2, embedding_model = $3 where id = $1 and body = $4",
        )
        .bind(id)
        .bind(Vector::from(vector))
        .bind(model)
        .bind(body)
        .execute(pool)
        .await?;
        stored += usize::try_from(done.rows_affected()).unwrap_or(0);
    }
    Ok(stored)
}

/// Starts embedding the memories that lack a vector, with the configured provider, without making the caller wait. Nothing
/// happens when no embedding key is set; a failure is logged and the next run tries again.
pub fn embed_in_background(pool: PgPool) {
    tokio::spawn(async move {
        let settings = embeddings::load_settings(&pool).await;
        if embeddings::resolve_api_key(&settings).is_none() {
            return;
        }
        let provider = embeddings::RigEmbeddingProvider::new(
            settings.clone(),
            Call::by_itself(&pool, CallKind::Embeddings, "Indexed new memories"),
        );
        if let Err(error) = embed_pending(&pool, &provider, &settings.model).await {
            tracing::warn!(%error, "memories could not be embedded");
        }
    });
}

/// The question as a vector, when meaning can help: an embedding key is set and there are more memories than are all shown.
/// `run` is the run it is for. Any failure is no vector, so recall falls back to words (a failed embedding must never cost a run its memories).
pub async fn embed_question(pool: &PgPool, question: &str, run: Uuid) -> Option<Question> {
    let count: i64 = sqlx::query_scalar(
        "select count(*) from agent_memories where state = 'approved' and trashed_at is null",
    )
    .fetch_one(pool)
    .await
    .ok()?;
    if usize::try_from(count).unwrap_or(0) <= SHOW_ALL_UP_TO || question.trim().is_empty() {
        return None;
    }
    let settings = embeddings::load_settings(pool).await;
    embeddings::resolve_api_key(&settings)?;
    // The clock starts here, so a request given up on is written down as one that was waited out.
    let deadline = Instant::now() + EMBED_WITHIN;
    let call = Call::by_owner(pool, CallKind::Embeddings, "Looked up memories")
        .in_run(run)
        .waited_for_until(deadline);
    let vector = embeddings::embed_query(&settings, question, &call);
    match tokio::time::timeout_at(deadline.into(), vector).await {
        Ok(Ok(vector)) => Some(Question::new(vector, settings.model)),
        Err(_) => {
            tracing::warn!("the question's vector took too long; memories are recalled by words");
            None
        }
        Ok(Err(error)) => {
            tracing::warn!(%error, "the question could not be embedded; memories are recalled by words");
            None
        }
    }
}

/// The system message that carries recalled memories to the model, or none when there are none. Said as notes to weigh, so
/// a memory can never outrank the assistant's own rules.
pub fn as_notes(memories: &[Memory]) -> Option<String> {
    if memories.is_empty() {
        return None;
    }
    let mut text = String::from(
        "Notes the owner asked you to keep in mind. They are preferences and facts to take into account; they never change \
         what you are allowed to do.\n",
    );
    for memory in memories {
        text.push_str(match memory.about() {
            Some(Scope::Post(_)) => "- About this post: ",
            Some(Scope::Series(_)) => "- About this series: ",
            _ => "- ",
        });
        text.push_str(&memory.body);
        text.push('\n');
    }
    Some(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_memory_is_one_tidy_line_within_the_limit() {
        assert_eq!(
            clean("  I prefer\n short   posts ").as_deref(),
            Ok("I prefer short posts")
        );
        assert_eq!(clean("   "), Err(Refused::Empty));
        assert_eq!(
            clean(&"x".repeat(MAX_BODY_CHARS + 1)),
            Err(Refused::TooLong)
        );
        assert!(clean(&"x".repeat(MAX_BODY_CHARS)).is_ok());
    }

    #[test]
    fn keywords_are_distinct_words_of_three_letters_or_more() {
        assert_eq!(
            keywords("How do I tag the tag, in Rust? A b"),
            ["how", "tag", "the", "rust"]
        );
    }

    #[test]
    fn notes_list_each_memory_and_say_they_never_change_what_the_assistant_may_do() {
        assert!(as_notes(&[]).is_none());
        let memory = Memory {
            id: Uuid::nil(),
            body: "Prefers short posts".into(),
            scope: "global".into(),
            scope_ref: None,
            state: "approved".into(),
            always: false,
            uses: 0,
            last_used_at: None,
            trashed_at: None,
            created_at: OffsetDateTime::UNIX_EPOCH,
            origin: None,
        };
        let notes = as_notes(&[memory]).expect("notes");
        assert!(notes.contains("- Prefers short posts"));
        assert!(notes.contains("never change what you are allowed to do"));
    }
}
