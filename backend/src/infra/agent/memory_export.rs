//! Everything the assistant remembers, as a file the owner keeps (docs/AGENT-PLAN.md §48, §54): offered before a Forget, so
//! clearing notes is never the only copy. Rejected proposals are left out: they exist only so a text is never proposed again.

use std::fmt::Write as _;

use agent_ports::stores::{MemoryFilter, MemoryState};
use time::Date;

use super::memory::{self, Memory};
use super::stores::Stores;
use crate::error::AppError;

/// Every note that is not a rejected proposal: approved, proposed, and the ones waiting in the Trash.
pub async fn all(stores: &Stores) -> Result<Vec<Memory>, AppError> {
    let held = MemoryFilter {
        states: Some(vec![MemoryState::Approved, MemoryState::Proposed]),
        ..MemoryFilter::default()
    };
    let mut notes = memory::matching(stores, &held).await?;
    notes.reverse();
    notes.sort_by(|a, b| {
        (&a.scope, &a.scope_ref, b.always).cmp(&(&b.scope, &b.scope_ref, a.always))
    });
    Ok(notes)
}

/// The notes as Markdown, one section per scope, each note a bullet that says what the page shows beside it.
pub fn markdown(notes: &[Memory], on: Date) -> String {
    let mut out = format!(
        "# Assistant memory\n\nExported {on}. {} notes.\n",
        notes.len()
    );
    let mut section: Option<(&str, Option<&str>)> = None;
    for note in notes {
        let key = (note.scope.as_str(), note.scope_ref.as_deref());
        if section != Some(key) {
            let heading = match key {
                ("global", _) => "Everywhere".to_owned(),
                ("series", reference) => format!("Series “{}”", reference.unwrap_or_default()),
                (_, reference) => format!("Post “{}”", reference.unwrap_or_default()),
            };
            let _ = write!(out, "\n## {heading}\n\n");
            section = Some(key);
        }
        let mut flags = Vec::new();
        if note.always {
            flags.push("always");
        }
        if note.state == "proposed" {
            flags.push("proposed");
        }
        if note.trashed_at.is_some() {
            flags.push("in the Trash");
        }
        let flags = if flags.is_empty() {
            String::new()
        } else {
            format!(" _({})_", flags.join(", "))
        };
        let _ = writeln!(out, "- {}{flags}", note.body);
        if let Some(origin) = &note.origin {
            let _ = writeln!(out, "  - {origin}");
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::OffsetDateTime;
    use time::macros::date;
    use uuid::Uuid;

    fn note(body: &str, scope: &str, reference: Option<&str>) -> Memory {
        Memory {
            id: Uuid::now_v7(),
            body: body.to_owned(),
            scope: scope.to_owned(),
            scope_ref: reference.map(str::to_owned),
            state: "approved".to_owned(),
            always: false,
            uses: 0,
            last_used_at: None,
            trashed_at: None,
            created_at: OffsetDateTime::UNIX_EPOCH,
            origin: None,
        }
    }

    #[test]
    fn notes_are_grouped_by_scope_with_their_flags_and_origin() {
        let pinned = Memory {
            always: true,
            ..note("Avoid the word leverage", "global", None)
        };
        let proposed = Memory {
            state: "proposed".to_owned(),
            origin: Some("You said: “never use semicolons”".to_owned()),
            ..note("Never use semicolons", "global", None)
        };
        let trashed = Memory {
            trashed_at: Some(OffsetDateTime::UNIX_EPOCH),
            ..note("Old habit", "document", Some("wal"))
        };

        let text = markdown(&[pinned, proposed, trashed], date!(2026 - 12 - 21));

        assert_eq!(
            text,
            "# Assistant memory\n\nExported 2026-12-21. 3 notes.\n\n## Everywhere\n\n\
             - Avoid the word leverage _(always)_\n\
             - Never use semicolons _(proposed)_\n  - You said: “never use semicolons”\n\n\
             ## Post “wal”\n\n- Old habit _(in the Trash)_\n"
        );
    }
}
