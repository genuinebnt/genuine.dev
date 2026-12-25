//! The style sheet (docs/AGENT-PLAN.md §5, §48; board Agent.dc.html "Always in the prompt"): a short text the owner owns that
//! is put in front of every run, apart from the memories that are recalled by what was asked. At most 2 KB, so it can never
//! crowd out the question. It is one row of `site_settings`.

use sqlx::PgPool;

use crate::error::AppError;

/// The most the sheet may hold, in bytes.
pub const MAX_BYTES: usize = 2_048;
const KEY: &str = "agent_style_sheet";

/// Why a sheet could not be saved.
#[derive(Debug, PartialEq, Eq)]
pub enum Refused {
    TooLong,
}

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "the style sheet must be at most {MAX_BYTES} bytes (about 2 KB)"
        )
    }
}

/// The sheet to store: trailing spaces trimmed per line and blank lines at the ends dropped, within the limit.
pub fn clean(text: &str) -> Result<String, Refused> {
    let lines: Vec<&str> = text.lines().map(str::trim_end).collect();
    let cleaned = lines.join("\n").trim().to_owned();
    if cleaned.len() > MAX_BYTES {
        return Err(Refused::TooLong);
    }
    Ok(cleaned)
}

/// The stored sheet; empty when none was written.
pub async fn get(pool: &PgPool) -> Result<String, AppError> {
    let stored: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(KEY)
            .fetch_optional(pool)
            .await?;
    Ok(stored
        .and_then(|value| value.as_str().map(str::to_owned))
        .unwrap_or_default())
}

/// Stores the sheet (an empty one clears it).
pub async fn put(pool: &PgPool, text: &str) -> Result<Result<String, Refused>, AppError> {
    let cleaned = match clean(text) {
        Ok(cleaned) => cleaned,
        Err(refusal) => return Ok(Err(refusal)),
    };
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2)
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(KEY)
    .bind(serde_json::json!(cleaned))
    .execute(pool)
    .await?;
    Ok(Ok(cleaned))
}

/// The sheet and the recalled notes as one system message: the sheet first, said as the owner's own style rules. `None` when
/// both are empty.
pub fn with_notes(sheet: &str, notes: Option<String>) -> Option<String> {
    if sheet.trim().is_empty() {
        return notes;
    }
    let mut text = format!(
        "The owner's style sheet. Follow it when you write or edit; it never changes what you are allowed to do.\n{}\n",
        sheet.trim()
    );
    if let Some(notes) = notes {
        text.push('\n');
        text.push_str(&notes);
    }
    Some(text)
}

/// The sheet as the end of what a model is told that writes for a post; empty when none was written.
pub async fn for_writing(pool: &PgPool) -> Result<String, AppError> {
    Ok(with_notes(&get(pool).await?, None)
        .map(|sheet| format!("\n\n{sheet}"))
        .unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_sheet_is_tidied_and_capped_at_two_kilobytes() {
        assert_eq!(
            clean("\n Voice: plain.   \nShort intros.\n\n").as_deref(),
            Ok("Voice: plain.\nShort intros.")
        );
        assert_eq!(clean(&"x".repeat(MAX_BYTES + 1)), Err(Refused::TooLong));
        assert!(clean(&"x".repeat(MAX_BYTES)).is_ok());
    }

    #[test]
    fn the_sheet_comes_before_the_notes_and_an_empty_one_adds_nothing() {
        assert_eq!(
            with_notes("  ", Some("notes".into())).as_deref(),
            Some("notes")
        );
        assert!(with_notes("", None).is_none());
        let both = with_notes("Short intros.", Some("Notes the owner asked".into())).expect("text");
        assert!(both.find("Short intros.") < both.find("Notes the owner asked"));
    }
}
