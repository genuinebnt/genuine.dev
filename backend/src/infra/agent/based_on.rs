//! What a suggestion was based on that the owner did not write (docs/redesign/AssistantScreens.html, docs/AGENT-THREATS.md): the
//! pages, comments, files and answers a run had read when it made the suggestion, named so the owner can look before saying
//! yes. It is read from the run's own log, where every result that carried outside text is marked, so nothing is stored
//! twice and a source cannot be left out by the model.

use agent_core::{CallId, Message, Part, Provenance, Role, ToolCall};
use agent_ports::StepRecord;
use serde::Serialize;
use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use url::Url;
use uuid::Uuid;

use super::inbox::Waiting;
use super::{admin_ops, check_pack, files, imported_drafts, lookup_pack, web_pack};
use crate::error::AppError;

/// How much of a comment is quoted.
const QUOTE_CHARS: usize = 160;

/// One thing the owner did not write.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Source {
    /// A page on the web.
    Page { title: String, url: String },
    /// What a reviewer or a visitor left.
    Comment { by: String, words: String },
    /// A file the owner attached: whoever made it wrote what is in it.
    File { name: String },
    /// A draft made from someone else's document.
    ImportedDraft { slug: String },
    /// An earlier answer of the conversation, which may repeat what it had read.
    EarlierAnswer,
    /// Text the run was given to start with: what the owner had open, or what set a routine off.
    GivenText,
    /// A look-up whose answer names nothing more exact; the screen words the call.
    Lookup { tool: String, args: Value },
    /// A step this build cannot read back, which may have held anything.
    Unreadable,
}

/// What `run` had read of other people's words, in the order it read them. `until` leaves out what it read after that
/// moment, for a suggestion it made before it went on.
pub async fn of_run(
    pool: &PgPool,
    run: Uuid,
    until: Option<OffsetDateTime>,
) -> Result<Vec<Source>, AppError> {
    let rows: Vec<(i64, i64, String, Value)> = sqlx::query_as(
        "select seq, at_ms, kind, payload from agent_run_steps
         where run_id = $1 and ($2::timestamptz is null or recorded_at <= $2) order by seq",
    )
    .bind(run)
    .bind(until)
    .fetch_all(pool)
    .await?;
    // A log that is gone (`retention`) says nothing about what was read, and must not read as "only the owner's words".
    if rows.is_empty() {
        return Ok(vec![Source::Unreadable]);
    }
    let records: Vec<StepRecord> = rows
        .into_iter()
        .map(|(seq, at_ms, kind, payload)| StepRecord {
            seq: u64::try_from(seq).unwrap_or_default(),
            at_ms: u64::try_from(at_ms).unwrap_or_default(),
            kind,
            payload,
        })
        .collect();
    Ok(from_log(&records))
}

/// Notes on each waiting change what it was based on. One change of a run is asked after another, so each is read up to
/// when it was asked.
pub async fn note_on(pool: &PgPool, waiting: &mut [Waiting]) -> Result<(), AppError> {
    let mut known: Vec<(Uuid, OffsetDateTime, Vec<Source>)> = Vec::new();
    // An outside program leaves its suggestion without a run, and what it had read is not known here.
    let by_a_run = |item: &&mut Waiting| {
        item.proposal
            .as_ref()
            .is_none_or(|left| left.id != item.run)
    };
    for item in waiting.iter_mut().filter(by_a_run) {
        let read = known
            .iter()
            .find(|(run, until, _)| *run == item.run && *until == item.asked_at)
            .map(|(_, _, read)| read.clone());
        item.based_on = Some(match read {
            Some(read) => read,
            None => {
                let read = of_run(pool, item.run, Some(item.asked_at)).await?;
                known.push((item.run, item.asked_at, read.clone()));
                read
            }
        });
    }
    Ok(())
}

/// The sources in a run's log, each once.
pub fn from_log(records: &[StepRecord]) -> Vec<Source> {
    let mut calls: Vec<ToolCall> = Vec::new();
    let mut found: Vec<Source> = Vec::new();
    for record in records {
        let read = match record.decode() {
            Ok((_, messages)) => messages
                .iter()
                .flat_map(|message| in_message(message, &mut calls))
                .collect(),
            Err(_) => vec![Source::Unreadable],
        };
        for source in read {
            if !found.contains(&source) {
                found.push(source);
            }
        }
    }
    found
}

/// The sources one message carries. The calls it makes are added to `calls`, so a later result can be told by its call.
fn in_message(message: &Message, calls: &mut Vec<ToolCall>) -> Vec<Source> {
    let mut found = Vec::new();
    for part in &message.parts {
        match part {
            Part::ToolCall { call } => calls.push(call.clone()),
            Part::Text {
                text,
                provenance: Some(Provenance::Outside),
            } => found.push(match (message.role, files::name_in(text)) {
                (Role::User, Some(name)) => Source::File {
                    name: name.to_owned(),
                },
                (Role::User, None) => Source::GivenText,
                _ => Source::EarlierAnswer,
            }),
            Part::File {
                file,
                provenance: Some(Provenance::Outside),
            } => found.push(Source::File {
                name: file.name.clone(),
            }),
            Part::ToolResult {
                call,
                content,
                provenance: Some(Provenance::Outside),
                ..
            } => found.extend(in_result(call, content, calls)),
            _ => {}
        }
    }
    found
}

/// The sources a tool's answer names, or the look-up itself when it names none.
fn in_result(id: &CallId, content: &Value, calls: &[ToolCall]) -> Vec<Source> {
    let Some(call) = calls.iter().find(|call| call.id == *id) else {
        return vec![Source::Unreadable];
    };
    let named = match call.tool.as_str() {
        web_pack::RESEARCH => pages(&content["sources"], "title", "url"),
        check_pack::REVIEW => pages(&content["sources"]["problems"], "source", "source"),
        lookup_pack::PAPER => page(&content["result"], "title", "url")
            .into_iter()
            .collect(),
        "admin.read" => match call.args["operation"].as_str() {
            Some("reviews.comments") => comments(content, "author"),
            Some("guestbook.list") => comments(content, "name"),
            // The owner's own pages carry outside text only when they show a draft that came from elsewhere.
            Some(name) if admin_ops::read_op(name).is_some_and(|op| !op.returns_outside_text()) => {
                imported(&call.args)
            }
            _ => Vec::new(),
        },
        tool if tool.starts_with("docs.") => imported(&call.args),
        _ => Vec::new(),
    };
    if named.is_empty() {
        vec![Source::Lookup {
            tool: call.tool.to_string(),
            args: call.args.clone(),
        }]
    } else {
        named
    }
}

/// The drafts a call was about.
fn imported(args: &Value) -> Vec<Source> {
    imported_drafts::slugs_in(args)
        .into_iter()
        .map(|slug| Source::ImportedDraft { slug })
        .collect()
}

fn pages(rows: &Value, title: &str, address: &str) -> Vec<Source> {
    rows.as_array()
        .into_iter()
        .flatten()
        .filter_map(|row| page(row, title, address))
        .collect()
}

/// A page, when `row` gives an address the owner can open.
fn page(row: &Value, title: &str, address: &str) -> Option<Source> {
    let address = row[address].as_str()?;
    Url::parse(address)
        .ok()
        .filter(|url| matches!(url.scheme(), "http" | "https"))?;
    Some(Source::Page {
        title: row[title].as_str().unwrap_or(address).to_owned(),
        url: address.to_owned(),
    })
}

/// What others wrote among `rows`; the owner's own replies are not theirs.
fn comments(rows: &Value, by: &str) -> Vec<Source> {
    rows.as_array()
        .into_iter()
        .flatten()
        .filter(|row| row["from_owner"] != Value::Bool(true))
        .filter_map(|row| {
            Some(Source::Comment {
                by: row[by].as_str().unwrap_or_default().to_owned(),
                words: quote(row["body"].as_str()?),
            })
        })
        .collect()
}

fn quote(words: &str) -> String {
    let words = words.split_whitespace().collect::<Vec<_>>().join(" ");
    if words.chars().count() <= QUOTE_CHARS {
        return words;
    }
    let cut: String = words.chars().take(QUOTE_CHARS).collect();
    format!("{}…", cut.trim_end())
}

#[cfg(test)]
mod tests {
    use agent_core::{Event, FileRef, ToolName, ToolOutcome, Usage};
    use serde_json::json;

    use super::*;

    fn record(event: &Event, messages: &[Message]) -> StepRecord {
        StepRecord::with_messages(0, event, messages).expect("record")
    }

    fn start(messages: &[Message]) -> StepRecord {
        let event = Event::Start {
            now_ms: 0,
            outside_text: true,
        };
        record(&event, messages)
    }

    /// The two records of one call: the model asks, the tool answers with text from `provenance`.
    fn looked_up(
        tool: &str,
        args: Value,
        content: Value,
        provenance: Provenance,
    ) -> [StepRecord; 2] {
        let call = ToolCall {
            id: CallId::new("c1").expect("id"),
            tool: ToolName::new(tool).expect("tool"),
            args,
        };
        let asked = Event::ModelFinished {
            now_ms: 1,
            usage: Usage::default(),
            calls: vec![call.clone()],
            attempts: 1,
            unmade_change: false,
        };
        let answered = Event::ToolResult {
            now_ms: 2,
            call: call.id.clone(),
            outcome: ToolOutcome::Ok {
                result_hash: 1,
                new_artifact: false,
                proposal_range: None,
                outside_text: provenance == Provenance::Outside,
                spent: Usage::default(),
            },
        };
        let result = Part::ToolResult {
            call: call.id.clone(),
            content,
            is_error: false,
            provenance: Some(provenance),
        };
        [
            record(
                &asked,
                &[Message {
                    role: Role::Assistant,
                    parts: vec![Part::ToolCall { call }],
                }],
            ),
            record(
                &answered,
                &[Message {
                    role: Role::Tool,
                    parts: vec![result],
                }],
            ),
        ]
    }

    fn lookup(tool: &str, args: Value) -> Source {
        Source::Lookup {
            tool: tool.to_owned(),
            args,
        }
    }

    #[test]
    fn a_run_that_read_only_the_owners_words_was_based_on_nothing_else() {
        let log = looked_up(
            "docs.get",
            json!({ "slug": "wal" }),
            json!({ "body": "mine" }),
            Provenance::System,
        );
        assert_eq!(from_log(&log), []);
    }

    #[test]
    fn web_research_names_the_pages_it_read_each_once() {
        let page = |n: usize| json!({ "n": n, "title": "Asynchronous Commit", "url": "https://www.postgresql.org/docs/wal", "host": "www.postgresql.org" });
        let log = looked_up(
            web_pack::RESEARCH,
            json!({ "question": "when does it flush" }),
            json!({ "answer": "at commit", "sources": [page(1), page(2)] }),
            Provenance::Outside,
        );
        assert_eq!(
            from_log(&log),
            [Source::Page {
                title: "Asynchronous Commit".to_owned(),
                url: "https://www.postgresql.org/docs/wal".to_owned()
            }]
        );
    }

    #[test]
    fn an_address_that_is_not_a_web_page_is_not_offered_as_one() {
        let args = json!({ "question": "q" });
        let log = looked_up(
            web_pack::RESEARCH,
            args.clone(),
            json!({ "sources": [{ "title": "Click me", "url": "javascript:alert(1)" }] }),
            Provenance::Outside,
        );
        assert_eq!(from_log(&log), [lookup(web_pack::RESEARCH, args)]);
    }

    #[test]
    fn comments_are_quoted_without_the_owners_own_replies() {
        let log = looked_up(
            "admin.read",
            json!({ "operation": "reviews.comments", "params": { "token": "t" } }),
            json!([
                { "author": "Ana", "body": "Isn't this\nonly true at commit?", "from_owner": false },
                { "author": "Me", "body": "Yes", "from_owner": true },
            ]),
            Provenance::Outside,
        );
        assert_eq!(
            from_log(&log),
            [Source::Comment {
                by: "Ana".to_owned(),
                words: "Isn't this only true at commit?".to_owned()
            }]
        );
    }

    #[test]
    fn an_answer_that_names_nothing_is_told_by_its_look_up() {
        let args = json!({ "operation": "analytics.readers", "params": {} });
        let log = looked_up(
            "admin.read",
            args.clone(),
            json!({ "referrers": ["example.org"] }),
            Provenance::Outside,
        );
        assert_eq!(from_log(&log), [lookup("admin.read", args)]);
    }

    #[test]
    fn a_draft_made_from_someone_elses_document_is_named_by_its_slug() {
        let gist = || {
            [Source::ImportedDraft {
                slug: "gist".to_owned(),
            }]
        };
        let through_the_admin = json!({ "operation": "docs.get", "params": { "slug": "gist" } });
        for (tool, args) in [
            ("admin.read", through_the_admin),
            ("docs.outline", json!({ "slug": "gist" })),
        ] {
            let log = looked_up(tool, args, json!({ "slug": "gist" }), Provenance::Outside);
            assert_eq!(from_log(&log), gist(), "{tool}");
        }
    }

    #[test]
    fn what_came_with_the_question_is_told_apart_from_an_earlier_answer() {
        let outside = |role, text: &str| Message::sourced(role, Provenance::Outside, text);
        let mut question = outside(
            Role::User,
            "<file name=\"notes \"v2\".md\">\nwords\n</file>",
        );
        question.parts.push(Part::File {
            file: FileRef {
                id: "1".to_owned(),
                name: "chart.png".to_owned(),
                media_type: "image/png".to_owned(),
            },
            provenance: Some(Provenance::Outside),
        });
        let log = start(&[
            outside(Role::Assistant, "earlier"),
            outside(Role::User, "a page the owner has open"),
            question,
        ]);
        let file = |name: &str| Source::File {
            name: name.to_owned(),
        };
        assert_eq!(
            from_log(&[log]),
            [
                Source::EarlierAnswer,
                Source::GivenText,
                file("notes \"v2\".md"),
                file("chart.png")
            ]
        );
    }

    #[test]
    fn a_step_that_cannot_be_read_back_is_said_and_not_passed_over() {
        let mut log = start(&[]);
        log.payload = json!({ "event": { "event": "from_the_future" }, "messages": [] });
        assert_eq!(from_log(&[log]), [Source::Unreadable]);
    }
}
