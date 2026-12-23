//! The assistant's journal row for a write, sent with it so the route can write both in one transaction (docs/AGENT-PLAN.md
//! §56, ADR-185). Only the assistant sends one, and only with the `x-assistant-run` header naming its run.

use axum::http::HeaderMap;
use serde::Deserialize;
use uuid::Uuid;

use crate::api::ApiError;
use crate::app::ports::{ChangeNote, MadeChange};

/// The journal row that goes with a write.
#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JournalNote {
    /// The write is a change the assistant made. The caller may choose the row's id, so it knows it without an answer.
    Made {
        #[serde(default)]
        id: Option<Uuid>,
        #[serde(default)]
        call: Option<String>,
        tool: String,
        target_kind: String,
        target_id: String,
        before: serde_json::Value,
        after: serde_json::Value,
    },
    /// The write puts back the change journaled as `entry` (Redo is the same again).
    Undo {
        entry: Uuid,
        key: Option<String>,
        target: Option<String>,
    },
}

impl JournalNote {
    /// The note as the write stores it, with the id of the row it makes; a note without a run is not honoured.
    fn into_change(self, headers: &HeaderMap) -> Result<(ChangeNote, Option<Uuid>), ApiError> {
        let run = headers
            .get(crate::infra::agent::ASSISTANT_RUN_HEADER)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| Uuid::parse_str(value.trim()).ok())
            .ok_or_else(|| {
                ApiError::BadRequest(
                    "a journal note needs the assistant's run in x-assistant-run".to_owned(),
                )
            })?;
        Ok(match self {
            JournalNote::Made {
                id,
                call,
                tool,
                target_kind,
                target_id,
                before,
                after,
            } => {
                let id = id.unwrap_or_else(Uuid::now_v7);
                (
                    ChangeNote::Made(MadeChange {
                        id,
                        run,
                        call,
                        tool,
                        target_kind,
                        target_id,
                        before,
                        after,
                    }),
                    Some(id),
                )
            }
            JournalNote::Undo { entry, key, target } => {
                (ChangeNote::TakenBack { entry, key, target }, None)
            }
        })
    }

    /// What a handler does with the note its request may carry: the change to write and the id of the row it makes.
    pub fn resolve(
        note: Option<Self>,
        headers: &HeaderMap,
    ) -> Result<(Option<ChangeNote>, Option<Uuid>), ApiError> {
        match note {
            None => Ok((None, None)),
            Some(note) => note
                .into_change(headers)
                .map(|(change, made)| (Some(change), made)),
        }
    }
}

/// A request body that may carry a journal note next to its own fields.
#[derive(Deserialize)]
pub struct Noted<T> {
    #[serde(flatten)]
    pub body: T,
    #[serde(default)]
    pub journal: Option<JournalNote>,
}

/// The body of a request that has nothing of its own but may carry a journal note (a `DELETE`).
#[derive(Deserialize)]
pub struct NoteOnly {
    #[serde(default)]
    pub journal: Option<JournalNote>,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run_header(run: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert(
            crate::infra::agent::ASSISTANT_RUN_HEADER,
            run.parse().expect("header value"),
        );
        headers
    }

    #[test]
    fn a_journal_note_is_honoured_only_with_the_run_it_belongs_to() {
        let note: JournalNote = serde_json::from_value(serde_json::json!({
            "made": { "tool": "docs.replace_text", "target_kind": "document", "target_id": "wal",
                      "before": { "text": "a" }, "after": { "text": "b" } }
        }))
        .expect("a made note");
        assert!(
            note.into_change(&HeaderMap::new()).is_err(),
            "no run, no note"
        );

        let run = Uuid::now_v7();
        let note: JournalNote = serde_json::from_value(serde_json::json!({
            "made": { "tool": "docs.replace_text", "target_kind": "document", "target_id": "wal",
                      "before": {}, "after": {} }
        }))
        .expect("a made note");
        let (change, id) = note
            .into_change(&run_header(&run.to_string()))
            .expect("with its run");
        assert!(matches!(change, ChangeNote::Made(made) if made.run == run && Some(made.id) == id));
    }

    #[test]
    fn the_caller_may_choose_the_rows_id() {
        let chosen = Uuid::now_v7();
        let note: JournalNote = serde_json::from_value(serde_json::json!({
            "made": { "id": chosen, "tool": "t", "target_kind": "k", "target_id": "x", "before": {}, "after": {} }
        }))
        .expect("a made note");
        let (_, id) = note
            .into_change(&run_header(&Uuid::now_v7().to_string()))
            .expect("with a run");
        assert_eq!(id, Some(chosen));
    }

    #[test]
    fn an_undo_note_names_the_entry_and_the_key() {
        let entry = Uuid::now_v7();
        let note: JournalNote = serde_json::from_value(
            serde_json::json!({ "undo": { "entry": entry, "key": "press-1" } }),
        )
        .expect("an undo note");
        let (change, id) = note
            .into_change(&run_header(&Uuid::now_v7().to_string()))
            .expect("with a run");
        assert_eq!(id, None, "the inverse row's id is made when it is written");
        assert_eq!(
            change,
            ChangeNote::TakenBack {
                entry,
                key: Some("press-1".to_owned()),
                target: None
            }
        );
    }

    #[test]
    fn a_body_with_a_note_still_reads_as_the_plain_body() {
        #[derive(Deserialize)]
        struct Body {
            due: Option<String>,
        }
        let plain: Noted<Body> =
            serde_json::from_value(serde_json::json!({ "due": "2026-12-24" })).expect("plain");
        assert_eq!(plain.body.due.as_deref(), Some("2026-12-24"));
        assert!(plain.journal.is_none());
        let with: Noted<Body> = serde_json::from_value(serde_json::json!({
            "due": null,
            "journal": { "undo": { "entry": Uuid::now_v7() } }
        }))
        .expect("noted");
        assert!(with.body.due.is_none());
        assert!(with.journal.is_some());
    }
}
