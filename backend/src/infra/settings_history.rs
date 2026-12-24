//! The change log behind Settings → Settings history (docs/redesign board 27, M218). Every save of
//! a tracked setting keeps the value it replaced, so the newest change to each can be undone.
//! Only plain choices are tracked: anything that holds a credential (AI keys, the backup and
//! publish tokens) stays out, because a history row would copy it.

use serde::Serialize;
use serde_json::Value as JsonValue;
use sqlx::{FromRow, PgConnection, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

/// Settings the owner edits on their own pages, none of which carries a secret.
const TRACKED_KEYS: [&str; 22] = [
    "site_profile",
    "site_theme",
    "site_fonts",
    "site_layout",
    "navigation",
    "home_featured",
    "site_reading",
    "festivals",
    "home_layout",
    "analytics_rules",
    "feed_settings",
    "owner_alerts",
    "newsletter_digest",
    "writing_goal",
    "writing_defaults",
    "search_settings",
    "media_settings",
    "site_features",
    "site_words",
    "site_notice",
    "maintenance",
    "time_settings",
];

/// Old rows beyond this many per setting are dropped, so the log stays a recent history, not an archive.
const KEPT_PER_KEY: i64 = 50;

pub fn is_tracked(key: &str) -> bool {
    TRACKED_KEYS.contains(&key)
}

/// Runs in the same transaction as the save, so a change is never saved without its history row.
pub async fn record(
    conn: &mut PgConnection,
    key: &str,
    before: Option<&JsonValue>,
    after: &JsonValue,
) -> Result<(), AppError> {
    sqlx::query("insert into settings_history (key, before, after) values ($1, $2, $3)")
        .bind(key)
        .bind(before)
        .bind(after)
        .execute(&mut *conn)
        .await?;
    sqlx::query(
        "delete from settings_history where key = $1 and id not in \
         (select id from settings_history where key = $1 order by changed_at desc, id limit $2)",
    )
    .bind(key)
    .bind(KEPT_PER_KEY)
    .execute(&mut *conn)
    .await?;
    Ok(())
}

#[derive(Debug, Serialize, FromRow)]
pub struct Change {
    pub id: Uuid,
    pub key: String,
    #[serde(with = "time::serde::rfc3339")]
    pub changed_at: OffsetDateTime,
    pub actor: String,
    pub before: Option<JsonValue>,
    pub after: JsonValue,
    /// Only the newest change to a setting can be undone: undoing an older one would silently
    /// throw away the changes made after it.
    pub undoable: bool,
}

macro_rules! select_change {
    () => {
        "select h.id, h.key, h.changed_at, h.actor, h.before, h.after, \
         h.id = (select id from settings_history n where n.key = h.key \
                 order by n.changed_at desc, n.id limit 1) as undoable \
         from settings_history h"
    };
}

pub async fn recent(pool: &PgPool, limit: i64) -> Result<Vec<Change>, AppError> {
    Ok(sqlx::query_as::<_, Change>(concat!(
        select_change!(),
        " order by h.changed_at desc, h.id limit $1"
    ))
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

pub async fn find(pool: &PgPool, id: Uuid) -> Result<Option<Change>, AppError> {
    Ok(
        sqlx::query_as::<_, Change>(concat!(select_change!(), " where h.id = $1"))
            .bind(id)
            .fetch_optional(pool)
            .await?,
    )
}

/// Drops a row whose change was undone by removing the setting, since there is no value left to undo back to.
pub async fn forget(pool: &PgPool, id: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from settings_history where id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn credentials_are_never_tracked() {
        for key in [
            "ai_settings",
            "content_backup",
            "github_publish",
            "embedding_settings",
        ] {
            assert!(!is_tracked(key), "{key} holds a secret");
        }
    }

    #[test]
    fn the_pages_the_owner_edits_are_tracked() {
        assert!(is_tracked("feed_settings"));
        assert!(is_tracked("home_layout"));
    }
}
