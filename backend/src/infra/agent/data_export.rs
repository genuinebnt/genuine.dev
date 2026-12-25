//! Everything the assistant keeps, as files the owner can read without this site (docs/AGENT-PLAN.md §49 "Portability"): each
//! conversation as Markdown, the files attached to them, what the backup holds of the assistant as JSON, and one line for each
//! run. Offered before anything is deleted in bulk.

use std::collections::BTreeMap;
use std::io;

use axum::body::Bytes;
use futures_util::{Stream, StreamExt};
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::mpsc;
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::content_backup::collections::assistant_collections;
use crate::infra::content_backup::format::render_json;

const MAX_NAME_CHARS: usize = 60;

/// The files of the export, by their path in the archive.
pub async fn files(pool: &PgPool) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
    let mut files = conversations(pool).await?;
    let mut conn = pool.acquire().await?;
    for collection in assistant_collections() {
        let rows = collection.export(&mut conn).await?;
        files.insert(collection.file.to_owned(), render_json(rows)?);
    }
    files.append(&mut attached(pool).await?);
    files.insert(
        "saved-tests.json".to_owned(),
        render_json(saved_tests(pool).await?)?,
    );
    files.insert("runs.jsonl".to_owned(), run_lines(pool).await?.into_bytes());
    Ok(files)
}

/// Every step of every run as one JSON object a line: what was read, tried and answered. The rest of the export leaves the
/// steps out because they can be hundreds of megabytes, so they are sent as they are read and never held at once.
pub fn steps(pool: PgPool) -> impl Stream<Item = io::Result<Bytes>> {
    let (sender, receiver) = mpsc::channel(16);
    tokio::spawn(async move {
        let mut rows = sqlx::query_scalar::<_, String>(
            "select to_jsonb(steps)::text from agent_run_steps steps order by run_id, seq",
        )
        .fetch(&pool);
        while let Some(row) = rows.next().await {
            let line = row
                .map(|line| Bytes::from(line + "\n"))
                .map_err(io::Error::other);
            if sender.send(line).await.is_err() {
                return;
            }
        }
    });
    futures_util::stream::unfold(receiver, |mut receiver| async move {
        receiver.recv().await.map(|line| (line, receiver))
    })
}

/// Every conversation that is not deleted, the archived ones too.
async fn conversations(pool: &PgPool) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
    let threads: Vec<(Uuid, String, OffsetDateTime)> = sqlx::query_as(
        "select id, title, created_at from agent_threads where deleted_at is null order by created_at, id",
    )
    .fetch_all(pool)
    .await?;
    let mut files = BTreeMap::new();
    for (id, title, started) in threads {
        let turns: Vec<(Option<String>, String, Option<String>)> = sqlx::query_as(
            "select reply_quote, prompt, answer from agent_thread_turns
             where run_id in (select w.run_id from agent_turns_of($1) w) order by created_at",
        )
        .bind(id)
        .fetch_all(pool)
        .await?;
        files.insert(
            conversation_path(id, &title, started),
            transcript(&title, &turns).into_bytes(),
        );
    }
    Ok(files)
}

/// The runs the owner saved as tests, each with its log.
async fn saved_tests(pool: &PgPool) -> Result<serde_json::Value, AppError> {
    Ok(sqlx::query_scalar(
        "select coalesce(jsonb_agg(to_jsonb(test) order by created_at, id), '[]') from agent_run_tests test",
    )
    .fetch_one(pool)
    .await?)
}

/// Every file attached to a message of a conversation that is not deleted.
async fn attached(pool: &PgPool) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
    let files: Vec<(Uuid, String, Vec<u8>)> = sqlx::query_as(
        "select f.id, f.name, f.content from agent_files f
         where exists (select 1 from agent_turn_files t
                       join agent_thread_turns turn on turn.run_id = t.run_id
                       join agent_threads thread on thread.id = turn.thread_id
                       where t.file_id = f.id and thread.deleted_at is null)",
    )
    .fetch_all(pool)
    .await?;
    Ok(files
        .into_iter()
        .map(|(id, name, content)| (file_path(id, &name), content))
        .collect())
}

/// `files/019b4c-board.png`: its own name, with the end of its id ahead of it to keep two alike apart.
fn file_path(id: Uuid, name: &str) -> String {
    let safe: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '-'
            }
        })
        .collect();
    let id = id.simple().to_string();
    format!(
        "files/{}-{}",
        &id[id.len() - 6..],
        safe.trim_start_matches('.')
    )
}

/// `conversations/2026-12-22-ring-buffers-019b4c.md`: the day and title to find it by, the end of its id to keep two alike apart.
fn conversation_path(id: Uuid, title: &str, started: OffsetDateTime) -> String {
    let words = title
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    let name: String = words.chars().take(MAX_NAME_CHARS).collect();
    let id = id.simple().to_string();
    format!(
        "conversations/{}-{}-{}.md",
        started.date(),
        name.trim_matches('-'),
        &id[id.len() - 6..]
    )
}

/// The owner's questions as quotes, the answers as written: the same shape as the chat's own Export button.
/// Each turn is the words it replied to, the question and the answer.
fn transcript(title: &str, turns: &[(Option<String>, String, Option<String>)]) -> String {
    let mut text = format!("# {title}\n");
    for (quote, prompt, answer) in turns {
        text.push('\n');
        for line in quote.iter().flat_map(|quote| quote.lines()) {
            text.push_str("> > ");
            text.push_str(line);
            text.push('\n');
        }
        if quote.is_some() {
            text.push_str(">\n");
        }
        for line in prompt.trim().lines() {
            text.push_str("> ");
            text.push_str(line);
            text.push('\n');
        }
        if let Some(answer) = answer.as_deref().map(str::trim).filter(|a| !a.is_empty()) {
            text.push('\n');
            text.push_str(answer);
            text.push('\n');
        }
    }
    text
}

/// One JSON object a line for each run: what it was, how it ended and the kinds of its steps. What was said in the steps is left
/// out, because the conversations hold it already.
async fn run_lines(pool: &PgPool) -> Result<String, AppError> {
    let lines: Vec<String> = sqlx::query_scalar(
        "select ((to_jsonb(r) - 'owner_id') || jsonb_build_object('steps', coalesce(
                    (select jsonb_agg(jsonb_build_object('at_ms', s.at_ms, 'kind', s.kind) order by s.seq)
                     from agent_run_steps s where s.run_id = r.id), '[]'::jsonb)))::text
         from agent_runs r order by r.created_at, r.id",
    )
    .fetch_all(pool)
    .await?;
    let mut text = lines.join("\n");
    if !text.is_empty() {
        text.push('\n');
    }
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_conversation_reads_as_questions_quoted_and_answers_plain() {
        let turns = [
            (
                None,
                "Why a ring?\nAnd how big?".to_owned(),
                Some("It never grows.\n".to_owned()),
            ),
            (Some("never grows".to_owned()), "And then".to_owned(), None),
        ];
        assert_eq!(
            transcript("Rings", &turns),
            "# Rings\n\n> Why a ring?\n> And how big?\n\nIt never grows.\n\n> > never grows\n>\n> And then\n"
        );
    }

    #[test]
    fn a_title_or_a_file_name_that_could_leave_the_folder_cannot() {
        assert_eq!(
            file_path(Uuid::nil(), "../../etc/pass wd.png"),
            "files/000000--..-etc-pass-wd.png"
        );
        let path = conversation_path(
            Uuid::nil(),
            "../../etc/passwd: “a”",
            OffsetDateTime::UNIX_EPOCH,
        );
        assert_eq!(path, "conversations/1970-01-01-etc-passwd-a-000000.md");
    }
}
