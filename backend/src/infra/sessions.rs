//! The owner's signed-in devices: one row for each sign-in, listed in Settings and endable one by one.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

/// How the sign-in happened.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Method {
    Passphrase,
    Passkey,
    /// A token from before sessions were recorded, adopted when it renewed.
    Earlier,
}

impl Method {
    fn as_str(self) -> &'static str {
        match self {
            Self::Passphrase => "passphrase",
            Self::Passkey => "passkey",
            Self::Earlier => "earlier",
        }
    }
}

/// A session as Settings lists it.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct SessionRow {
    pub id: Uuid,
    pub method: String,
    pub user_agent: String,
    pub network: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub last_seen_at: OffsetDateTime,
}

/// `203.0.113.77` → `203.0.113.x`; an IPv6 address keeps its first three groups. Anything else (a proxy that
/// did not say) is kept as `unknown`.
pub fn network_of(address: &str) -> String {
    if let Some((network, _)) = address.rsplit_once('.')
        && address.split('.').count() == 4
    {
        return format!("{network}.x");
    }
    if address.contains(':') {
        let head: Vec<&str> = address.split(':').take(3).collect();
        return format!("{}::", head.join(":"));
    }
    "unknown".to_owned()
}

/// At most this much of a browser's user agent is kept.
const MAX_USER_AGENT: usize = 200;

pub struct PgSessionRepository {
    pool: PgPool,
}

impl PgSessionRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn open(
        &self,
        user_id: Uuid,
        method: Method,
        user_agent: &str,
        address: &str,
    ) -> Result<Uuid, AppError> {
        let id = Uuid::now_v7();
        sqlx::query(
            "insert into sessions (id, user_id, method, user_agent, network) values ($1, $2, $3, $4, $5)",
        )
        .bind(id)
        .bind(user_id)
        .bind(method.as_str())
        .bind(user_agent.chars().take(MAX_USER_AGENT).collect::<String>())
        .bind(network_of(address))
        .execute(&self.pool)
        .await?;
        Ok(id)
    }

    pub async fn list(&self, user_id: Uuid) -> Result<Vec<SessionRow>, AppError> {
        Ok(sqlx::query_as(
            "select id, method, user_agent, network, created_at, last_seen_at from sessions \
             where user_id = $1 and revoked_at is null and last_seen_at > now() - interval '30 days' \
             order by last_seen_at desc",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Ends one session; false when it is not this owner's or already ended.
    pub async fn revoke(&self, user_id: Uuid, id: Uuid) -> Result<bool, AppError> {
        let ended = sqlx::query(
            "update sessions set revoked_at = now() where id = $1 and user_id = $2 and revoked_at is null",
        )
        .bind(id)
        .bind(user_id)
        .execute(&self.pool)
        .await?;
        Ok(ended.rows_affected() > 0)
    }

    /// Ends every session, for "Sign out everywhere" (whose cutoff already refuses their tokens).
    pub async fn revoke_all(&self, user_id: Uuid) -> Result<(), AppError> {
        sqlx::query(
            "update sessions set revoked_at = now() where user_id = $1 and revoked_at is null",
        )
        .bind(user_id)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn touch(&self, id: Uuid) -> Result<(), AppError> {
        sqlx::query("update sessions set last_seen_at = now() where id = $1")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Sessions ended and still within what a token could outlive; loaded at start so a restart does not revive them.
    pub async fn revoked_ids(&self) -> Result<Vec<Uuid>, AppError> {
        Ok(sqlx::query_scalar(
            "select id from sessions where revoked_at is not null and revoked_at > now() - interval '90 days'",
        )
        .fetch_all(&self.pool)
        .await?)
    }
}

/// "Seen" is written at most this often for each session, so a busy page does not write on every request.
const TOUCH_EVERY: Duration = Duration::from_secs(5 * 60);
static LAST_TOUCH: LazyLock<Mutex<HashMap<Uuid, Instant>>> = LazyLock::new(Mutex::default);

/// True when `id` was not marked seen within [`TOUCH_EVERY`], and counts this moment as the mark.
pub fn due_for_touch(id: Uuid) -> bool {
    let mut seen = LAST_TOUCH
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let now = Instant::now();
    if seen.len() > 256 {
        seen.retain(|_, at| now.duration_since(*at) < TOUCH_EVERY);
    }
    match seen.get(&id) {
        Some(at) if now.duration_since(*at) < TOUCH_EVERY => false,
        _ => {
            seen.insert(id, now);
            true
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_address_is_rounded_to_its_network() {
        assert_eq!(network_of("203.0.113.77"), "203.0.113.x");
        assert_eq!(
            network_of("2001:db8:85a3:8d3:1319:8a2e:370:7348"),
            "2001:db8:85a3::"
        );
        assert_eq!(network_of("unknown"), "unknown");
    }

    #[test]
    fn a_session_is_marked_seen_once_in_a_while() {
        let id = Uuid::now_v7();
        assert!(due_for_touch(id));
        assert!(!due_for_touch(id));
    }
}
