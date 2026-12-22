//! What may leave suggestions in the owner's inbox, and how many may wait (docs/AGENT-PLAN.md §21, P5): one switch for the
//! owner's saved routines, one for outside clients such as Claude Desktop, one for the link suggestions publishing makes,
//! and a cap on how many wait at once. A conversation the owner is in is never held back: it asks with a card.

use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::proposals::{MAX_PENDING, Source};

/// Where the settings are kept in `site_settings`.
pub const KEY: &str = "agent_inbox";

/// The most the cap may be set to, so a loop that is left on still has a ceiling.
pub const CEILING: i64 = 200;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct InboxSettings {
    /// How many suggestions may wait for an answer at once.
    pub cap: i64,
    /// Whether a saved routine's run may leave suggestions.
    pub routines: bool,
    /// Whether an outside client (the MCP server) may leave suggestions.
    pub outside: bool,
    /// Whether publishing a post may leave link suggestions. Settings saved before there was such a switch read as on.
    #[serde(default = "on")]
    pub publishing: bool,
}

fn on() -> bool {
    true
}

impl Default for InboxSettings {
    fn default() -> Self {
        Self {
            cap: MAX_PENDING,
            routines: true,
            outside: true,
            publishing: true,
        }
    }
}

impl InboxSettings {
    /// What is wrong with these settings, in a sentence for the owner; none when they are acceptable.
    pub fn problem(&self) -> Option<String> {
        (!(1..=CEILING).contains(&self.cap))
            .then(|| format!("The most that can wait is between 1 and {CEILING}"))
    }

    /// Why `source` may not leave a suggestion now, in words for whoever asked; none when it may.
    pub fn refusal(&self, source: Source) -> Option<&'static str> {
        match source {
            Source::Background if !self.routines => {
                Some("the owner has switched off suggestions from routines (Settings → AI)")
            }
            Source::Mcp if !self.outside => {
                Some("the owner has switched off suggestions from outside clients (Settings → AI)")
            }
            Source::Publishing if !self.publishing => {
                Some("the owner has switched off suggestions from publishing (Settings → AI)")
            }
            _ => None,
        }
    }
}

/// The saved settings; the defaults when nothing was saved or the stored value cannot be read.
pub async fn load(pool: &PgPool) -> InboxSettings {
    let saved: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(KEY)
            .fetch_optional(pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, "the saved inbox settings could not be read");
                None
            });
    saved
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

/// Keeps the settings.
pub async fn save(pool: &PgPool, settings: &InboxSettings) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(KEY)
    .bind(serde_json::json!(settings))
    .execute(pool)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_switched_off_source_is_refused_and_a_conversation_never_is() {
        let off = InboxSettings {
            routines: false,
            outside: false,
            publishing: false,
            ..Default::default()
        };

        assert!(off.refusal(Source::Background).is_some());
        assert!(off.refusal(Source::Mcp).is_some());
        assert!(off.refusal(Source::Publishing).is_some());
        assert_eq!(off.refusal(Source::Chat), None);
        assert_eq!(InboxSettings::default().refusal(Source::Mcp), None);
    }

    #[test]
    fn a_cap_outside_one_to_the_ceiling_is_named_in_the_problem() {
        assert_eq!(InboxSettings::default().problem(), None);
        assert!(
            InboxSettings {
                cap: 0,
                ..Default::default()
            }
            .problem()
            .is_some()
        );
        assert!(
            InboxSettings {
                cap: CEILING + 1,
                ..Default::default()
            }
            .problem()
            .is_some()
        );
    }
}
