//! Answers the readers' helper has already given (docs/AGENT-PLAN.md §42.1), so many readers asking the same thing about the
//! same post cost one model call. An answer is found by a hash of everything it was made from: the helper's instructions,
//! the text it read, what is published, and the question. A change to any of them is a new question, and an answer is used for a
//! week at most. What a reader typed is never stored here.

use agent_core::{Frame, RunState};
use agent_runtime::hub::Watch;
use sha2::{Digest, Sha256};
use sqlx::PgPool;

use crate::error::AppError;

/// How long an answer is given again.
pub const KEEP_DAYS: i32 = 7;

/// What an answer depends on.
pub struct Asked<'a> {
    pub instructions: &'a str,
    pub model: &'a str,
    pub reading: Option<&'a str>,
    /// The prompt made from [`plain_question`], so wording that only differs in case or spacing finds the same answer.
    pub prompt: &'a str,
}

/// `question` without what does not change its answer: case, extra spaces and the marks at its end.
pub fn plain_question(question: &str) -> String {
    let words = question.split_whitespace().collect::<Vec<_>>().join(" ");
    words.trim_end_matches(['?', '.', '!', ' ']).to_lowercase()
}

/// The key of an answer to `asked` while the site is published as it is now.
pub async fn key(pool: &PgPool, asked: &Asked<'_>) -> Result<String, AppError> {
    // The helper can look at any published post, so an answer is only good while none of them has changed.
    let published: String = sqlx::query_scalar(
        "select count(*) || ' ' || coalesce(max(updated_at)::text, '') from documents where status = 'published'",
    )
    .fetch_one(pool)
    .await?;
    let mut hash = Sha256::new();
    for part in [
        asked.instructions,
        asked.model,
        asked.reading.unwrap_or(""),
        &published,
        asked.prompt,
    ] {
        // The length goes first, so text moving from one part to the next is a different key.
        hash.update(part.len().to_le_bytes());
        hash.update(part);
    }
    Ok(hash
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

/// The answer kept under `key`, counted as given once more.
pub async fn find(pool: &PgPool, key: &str) -> Result<Option<String>, AppError> {
    let answer = sqlx::query_scalar(
        "update agent_guest_answers set hits = hits + 1
         where key = $1 and made_at > now() - make_interval(days => $2) returning answer",
    )
    .bind(key)
    .bind(KEEP_DAYS)
    .fetch_optional(pool)
    .await?;
    Ok(answer)
}

/// Keeps `answer` under `key`, in place of an older one.
pub async fn keep(pool: &PgPool, key: &str, answer: &str) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into agent_guest_answers (key, answer) values ($1, $2)
         on conflict (key) do update set answer = excluded.answer, made_at = now(), hits = 0",
    )
    .bind(key)
    .bind(answer)
    .execute(pool)
    .await?;
    Ok(())
}

/// Follows a run to its end and keeps what it said, if it finished well.
pub async fn keep_when_done(pool: PgPool, key: String, mut watch: Watch) {
    let mut said = String::new();
    while let Some(frame) = watch.next().await {
        match frame {
            Frame::Text { text } => said.push_str(&text),
            Frame::Finished { run } => {
                if matches!(run.state, RunState::Done)
                    && !said.trim().is_empty()
                    && let Err(error) = keep(&pool, &key, &said).await
                {
                    tracing::warn!(%error, "an answer of the readers' helper could not be kept");
                }
                return;
            }
            Frame::Failed { .. } => return,
            _ => {}
        }
    }
}

/// Deletes the answers too old to be given again.
pub async fn purge(pool: &PgPool) -> Result<u64, sqlx::Error> {
    let deleted = sqlx::query(
        "delete from agent_guest_answers where made_at <= now() - make_interval(days => $1)",
    )
    .bind(KEEP_DAYS)
    .execute(pool)
    .await?;
    Ok(deleted.rows_affected())
}

#[cfg(test)]
mod tests {
    use super::plain_question;

    #[test]
    fn the_same_question_typed_another_way_is_the_same_question() {
        assert_eq!(
            plain_question("  What is  a Ring buffer?? "),
            plain_question("what is a ring buffer")
        );
        assert_ne!(plain_question("what is C"), plain_question("what is C++"));
    }
}
