//! The assistant's durable memory (docs/AGENT-PLAN.md §5, §54): what the owner asked it to keep in mind. Plain `sqlx` over
//! migration 0083's table. Recall is by scope first, then by words the question shares with a memory; embeddings are not
//! used yet.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

/// The longest a memory may be: a note to keep in mind, not a document.
pub const MAX_BODY_CHARS: usize = 500;
/// Memories at or under this many are all shown to the assistant; past it only the always-on ones and the best matches.
const SHOW_ALL_UP_TO: usize = 6;
const RECALL_LIMIT: i64 = 8;
/// What recall may add to a run's context, so memory can never crowd out the question.
const RECALL_CHAR_BUDGET: usize = 1_500;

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
}

const COLUMNS: &str =
    "id, body, scope, scope_ref, state, always, uses, last_used_at, trashed_at, created_at";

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

/// Keeps an approved global memory. The same words (ignoring case) are not kept twice.
pub async fn keep(
    pool: &PgPool,
    body: &str,
    always: bool,
    source_run: Option<Uuid>,
) -> Result<Result<Kept, Refused>, AppError> {
    let text = match clean(body) {
        Ok(text) => text,
        Err(refusal) => return Ok(Err(refusal)),
    };
    let existing: Option<Uuid> = sqlx::query_scalar(
        "select id from agent_memories where lower(body) = lower($1) and state = 'approved' and trashed_at is null",
    )
    .bind(&text)
    .fetch_optional(pool)
    .await?;
    if let Some(id) = existing {
        return Ok(Ok(Kept::Already(id)));
    }
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into agent_memories (id, body, always, source_run) values ($1, $2, $3, $4)",
    )
    .bind(id)
    .bind(&text)
    .bind(always)
    .bind(source_run)
    .execute(pool)
    .await?;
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

/// The owner's list: pinned first, then newest. `trashed` shows the Trash instead.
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
         where (trashed_at is not null) = $1 and ($2::text is null or body ilike $2)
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
}

/// Applies `patch`; false when there is no such memory. An edited body goes through the same checks as a new one.
pub async fn update(
    pool: &PgPool,
    id: Uuid,
    patch: Patch,
) -> Result<Result<bool, Refused>, AppError> {
    let body = match patch.body.as_deref().map(clean).transpose() {
        Ok(body) => body,
        Err(refusal) => return Ok(Err(refusal)),
    };
    let done = sqlx::query(
        "update agent_memories set
            body = coalesce($2, body),
            always = coalesce($3, always),
            trashed_at = case when $4::boolean is null then trashed_at when $4 then coalesce(trashed_at, now()) else null end,
            updated_at = now()
         where id = $1",
    )
    .bind(id)
    .bind(body)
    .bind(patch.always)
    .bind(patch.trashed)
    .execute(pool)
    .await?;
    Ok(Ok(done.rows_affected() > 0))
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

/// What to show the assistant before `question`: with few memories, all of them; with many, the always-on ones and the
/// best matches for the question's words. Only approved, un-trashed memories, global ones and those of a scope in `scopes`
/// (`("document", "a-slug")`). Within a character budget; each one shown counts as used.
pub async fn recall(
    pool: &PgPool,
    question: &str,
    scopes: &[(&str, &str)],
) -> Result<Vec<Memory>, AppError> {
    let scope_kinds: Vec<&str> = scopes.iter().map(|(kind, _)| *kind).collect();
    let scope_refs: Vec<&str> = scopes.iter().map(|(_, reference)| *reference).collect();
    let visible = format!(
        "select {COLUMNS} from agent_memories
         where state = 'approved' and trashed_at is null
           and (scope = 'global' or exists (
                select 1 from unnest($1::text[], $2::text[]) as s(kind, reference)
                where s.kind = agent_memories.scope and s.reference = agent_memories.scope_ref))"
    );
    let all: Vec<Memory> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "{visible} order by always desc, created_at desc"
    )))
    .bind(&scope_kinds)
    .bind(&scope_refs)
    .fetch_all(pool)
    .await?;

    let chosen: Vec<Memory> = if all.len() <= SHOW_ALL_UP_TO {
        all
    } else {
        let words = keywords(question);
        let mut picked: Vec<Memory> = all.iter().filter(|m| m.always).cloned().collect();
        let mut matching: Vec<(usize, &Memory)> = all
            .iter()
            .filter(|m| !m.always)
            .map(|m| {
                let body_words = keywords(&m.body);
                (words.iter().filter(|w| body_words.contains(w)).count(), m)
            })
            .filter(|(hits, _)| *hits > 0)
            .collect();
        matching.sort_by_key(|(hits, _)| std::cmp::Reverse(*hits));
        picked.extend(matching.into_iter().map(|(_, m)| m.clone()));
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
        text.push_str("- ");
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
        };
        let notes = as_notes(&[memory]).expect("notes");
        assert!(notes.contains("- Prefers short posts"));
        assert!(notes.contains("never change what you are allowed to do"));
    }
}
