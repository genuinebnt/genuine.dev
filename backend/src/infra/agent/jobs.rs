//! The jobs tray's list (docs/redesign board 16, docs/AGENT-PLAN.md §67): what the assistant is doing, what it is waiting
//! on the owner for, and what it finished lately. A snapshot, assembled from the live hub (what a run is saying now) and the
//! run index and conversation tables (what each run is called and how it ended); nothing is stored for it.

use std::collections::HashMap;

use agent_core::RunId;
use agent_ports::stores::Turn;
use agent_runtime::hub::LiveRun;
use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::stores::Stores;
use crate::error::AppError;

/// Finished runs older than this are not listed: the tray is for today, the Assistant page is for history.
const RECENT_HOURS: i32 = 24;
/// The most finished runs one snapshot lists.
const MAX_RECENT: i64 = 5;
/// Titles are the owner's own prompt; cut long ones for a row.
const TITLE_CHARS: usize = 80;
/// How much of an answer a finished row quotes.
const SUMMARY_CHARS: usize = 120;

/// A run that is going now.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct Running {
    pub run: Uuid,
    pub thread: Option<Uuid>,
    pub title: String,
    /// What its tool last said, in plain words.
    pub note: Option<String>,
    pub done: Option<u32>,
    pub total: Option<u32>,
    pub steps: usize,
    /// The owner paused it: it holds still until Resume.
    pub paused: bool,
    /// The AI cap holds it: it goes on by itself once there is budget again.
    pub out_of_budget: bool,
    /// The item its latest tool call is about, so that item's card can say it is being worked on.
    pub target: Option<Target>,
}

/// An item of the site a tool call names: its kind (`document`, `series`, `idea`) and its slug or id.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Target {
    pub kind: &'static str,
    pub id: String,
}

/// The item a call is about, from the tool's pack and the argument that names the item there. A call that names none (a
/// search, a setting) is about no item.
pub fn target_of(tool: &str, args: &serde_json::Value) -> Option<Target> {
    let named = |key: &str| {
        args.get(key)?
            .as_str()
            .filter(|value| !value.is_empty())
            .map(str::to_owned)
    };
    let (kind, id) = match tool.split_once('.')?.0 {
        "docs" => ("document", named("slug")?),
        "series" => ("series", named("series").or_else(|| named("slug"))?),
        "ideas" => ("idea", named("id")?),
        _ => return None,
    };
    Some(Target { kind, id })
}

/// A run that ended lately.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct Recent {
    pub run: Uuid,
    pub thread: Option<Uuid>,
    pub title: String,
    /// `finished`, `failed`, `stopped` or `interrupted`.
    pub ending: String,
    /// The first words of its answer.
    pub summary: Option<String>,
    #[serde(with = "time::serde::rfc3339")]
    pub ended_at: OffsetDateTime,
}

/// Which conversation a run belongs to and what it was asked.
#[derive(Debug, Clone)]
pub struct Named {
    pub thread_id: Uuid,
    pub prompt: String,
}

/// The first line of a prompt, cut to a row's width.
fn title_of(prompt: &str) -> String {
    let first = prompt.lines().next().unwrap_or_default().trim();
    if first.chars().count() <= TITLE_CHARS {
        return first.to_owned();
    }
    let cut: String = first.chars().take(TITLE_CHARS - 1).collect();
    format!("{}…", cut.trim_end())
}

/// The first sentence of an answer, cut to a row's width.
fn summary_of(answer: &str) -> Option<String> {
    let text = answer.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.is_empty() {
        return None;
    }
    let sentence_end = text
        .char_indices()
        .find(|(_, c)| matches!(c, '.' | '!' | '?'))
        .map(|(index, c)| index + c.len_utf8());
    let sentence = sentence_end.map_or(text.as_str(), |end| &text[..end]);
    if sentence.chars().count() <= SUMMARY_CHARS {
        return Some(sentence.to_owned());
    }
    let cut: String = sentence.chars().take(SUMMARY_CHARS - 1).collect();
    Some(format!("{}…", cut.trim_end()))
}

/// What the conversations call these runs.
pub async fn names(stores: &Stores, runs: &[Uuid]) -> Result<HashMap<Uuid, Named>, AppError> {
    let runs: Vec<RunId> = runs.iter().copied().map(RunId).collect();
    let turns = stores.conversations.by_run(&runs).await?;
    let named = |turn: Turn| {
        let run = turn.asked.run.0;
        let name = Named {
            thread_id: turn.conversation.0,
            prompt: turn.asked.question,
        };
        (run, name)
    };
    Ok(turns.into_iter().map(named).collect())
}

/// The runs going now, from the hub's live list. A run waiting for an answer is the owner's to act on, so it is not
/// "running"; it shows under what needs them.
pub async fn running(stores: &Stores, live: Vec<LiveRun>) -> Result<Vec<Running>, AppError> {
    let going: Vec<LiveRun> = live.into_iter().filter(|run| !run.waiting).collect();
    let ids: Vec<Uuid> = going.iter().map(|run| run.run.0).collect();
    let named = names(stores, &ids).await?;
    let mut rows: Vec<Running> = going
        .into_iter()
        .map(|run| {
            let name = named.get(&run.run.0);
            let said = run.said;
            Running {
                run: run.run.0,
                thread: name.map(|n| n.thread_id),
                title: name.map_or_else(|| "Working".to_owned(), |n| title_of(&n.prompt)),
                note: said.as_ref().and_then(|s| s.note.clone()),
                done: said.as_ref().and_then(|s| s.done),
                total: said.as_ref().and_then(|s| s.total),
                steps: run.steps,
                paused: run.paused,
                out_of_budget: run.out_of_budget,
                target: run
                    .latest_call
                    .as_ref()
                    .and_then(|call| target_of(call.tool.as_str(), &call.args)),
            }
        })
        .collect();
    // Oldest first so a row does not jump when another run starts.
    rows.sort_by_key(|row| row.run);
    Ok(rows)
}

#[derive(FromRow)]
struct EndedRow {
    id: Uuid,
    state: String,
    ended_at: OffsetDateTime,
    thread_id: Option<Uuid>,
    prompt: Option<String>,
    answer: Option<String>,
}

/// The owner's runs that ended lately, newest first.
pub async fn recent(pool: &PgPool) -> Result<Vec<Recent>, AppError> {
    let rows: Vec<EndedRow> = sqlx::query_as(
        "select r.id, r.state, r.ended_at, t.thread_id, t.prompt, t.answer
         from agent_runs r left join agent_thread_turns t on t.run_id = r.id
         where r.audience = 'admin' and r.state <> 'running' and r.ended_at > now() - make_interval(hours => $1)
         order by r.ended_at desc limit $2",
    )
    .bind(RECENT_HOURS)
    .bind(MAX_RECENT)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| Recent {
            run: row.id,
            thread: row.thread_id,
            title: row
                .prompt
                .as_deref()
                .map_or_else(|| "Assistant run".to_owned(), title_of),
            ending: row.state,
            summary: row.answer.as_deref().and_then(summary_of),
            ended_at: row.ended_at,
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_title_is_the_first_line_of_the_prompt_cut_to_a_row() {
        assert_eq!(title_of("Check all links\nand tell me"), "Check all links");
        let long = "a".repeat(200);
        let title = title_of(&long);
        assert_eq!(title.chars().count(), TITLE_CHARS);
        assert!(title.ends_with('…'));
    }

    #[test]
    fn a_call_is_about_the_item_its_pack_names_and_otherwise_about_none() {
        use serde_json::json;
        let doc = target_of("docs.replace_text", &json!({ "slug": "wal" })).expect("a document");
        assert_eq!((doc.kind, doc.id.as_str()), ("document", "wal"));
        let series = target_of("series.set_parts", &json!({ "series": "rust" })).expect("a series");
        assert_eq!(series.kind, "series");
        assert_eq!(
            target_of("ideas.update", &json!({ "id": "i1" })).map(|t| t.kind),
            Some("idea")
        );
        assert_eq!(target_of("docs.search", &json!({ "query": "x" })), None);
        assert_eq!(
            target_of("settings.set_theme", &json!({ "slug": "x" })),
            None
        );
        assert_eq!(target_of("docs.get", &json!({ "slug": "" })), None);
    }

    #[test]
    fn a_summary_is_the_first_sentence_and_nothing_when_there_is_no_answer() {
        assert_eq!(
            summary_of("Applied after you accepted.  Two more\nfollow."),
            Some("Applied after you accepted.".to_owned())
        );
        assert_eq!(summary_of("   "), None);
    }
}
