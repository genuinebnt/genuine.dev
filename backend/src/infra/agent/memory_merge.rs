//! One wording for notes that say the same thing (docs/AGENT-PLAN.md §54, "Clean up"). The model only words it: the owner reads
//! it, changes it and keeps it, or leaves the notes as they are.

use sqlx::PgPool;
use uuid::Uuid;

use super::memory::{MAX_BODY_CHARS, Memory};
use crate::app::ports::{AiMessage, AiRequest, Role, TextModel};
use crate::error::AppError;

/// The most notes one wording is made of; a group of alike notes is rarely more than three.
pub const MOST_NOTES: usize = 12;

const MAX_TOKENS: u32 = 300;

const SYSTEM: &str = "You are given notes an assistant keeps about its owner's preferences. They say almost the same thing. Write \
    ONE note that says everything they say, as short as it can be, in the owner's own words where possible, in the same form as \
    the notes. Keep every name, number, condition and exception that any of them has. Add nothing that none of them says. Where \
    two differ, the later one is right. Answer with the note alone: no quotes around it, no introduction.";

/// The notes among `ids` that are approved and not in the Trash, oldest first.
pub async fn notes(pool: &PgPool, ids: &[Uuid]) -> Result<Vec<Memory>, AppError> {
    Ok(sqlx::query_as(
        "select id, body, scope, scope_ref, state, always, uses, last_used_at, trashed_at, created_at, origin
         from agent_memories where id = any($1) and state = 'approved' and trashed_at is null
         order by created_at, id",
    )
    .bind(ids)
    .fetch_all(pool)
    .await?)
}

/// One note that says what all of `notes` say; `None` when the model gave none that could be kept.
pub async fn wording<M: TextModel>(
    model: &M,
    notes: &[Memory],
) -> Result<Option<String>, AppError> {
    let listed: String = notes
        .iter()
        .map(|note| format!("- {}\n", note.body))
        .collect();
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: listed,
                },
            ],
            max_tokens: MAX_TOKENS,
        })
        .await?;
    Ok(one_note(&answer.text))
}

fn one_note(answer: &str) -> Option<String> {
    let text = answer.split_whitespace().collect::<Vec<_>>().join(" ");
    let text = text.trim_start_matches("- ").trim_matches('"').trim();
    (!text.is_empty() && text.chars().count() <= MAX_BODY_CHARS).then(|| text.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_answer_is_taken_as_one_line_without_the_marks_around_it() {
        assert_eq!(
            one_note("- Short sentences,\n  British spelling.\n").as_deref(),
            Some("Short sentences, British spelling.")
        );
        assert_eq!(one_note("\"Use tables.\"").as_deref(), Some("Use tables."));
    }

    #[test]
    fn an_answer_that_could_not_be_kept_as_a_note_is_none() {
        assert_eq!(one_note("  \n"), None);
        assert_eq!(one_note(&"x".repeat(MAX_BODY_CHARS + 1)), None);
    }
}
