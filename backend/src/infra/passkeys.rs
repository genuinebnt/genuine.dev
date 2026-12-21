//! Passkey storage and the one-time challenges a ceremony runs on.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use aws_lc_rs::rand::fill;
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::webauthn::NewCredential;

/// A ceremony that takes longer than this has been abandoned.
const CHALLENGE_LIFETIME: Duration = Duration::from_secs(5 * 60);
/// Above this many open challenges, expired ones are dropped, and if that is not enough the oldest.
/// Sign-in options are public, so this bounds what a stranger can make the server remember.
const MAX_OPEN_CHALLENGES: usize = 256;

/// Challenges issued and not yet answered. In memory is right for one instance: a restart only
/// abandons ceremonies in flight, and the person tries again.
#[derive(Default)]
pub struct Challenges {
    open: Mutex<HashMap<Vec<u8>, Instant>>,
}

impl Challenges {
    pub fn issue(&self) -> Result<Vec<u8>, AppError> {
        let mut challenge = vec![0u8; 32];
        fill(&mut challenge).map_err(|_| AppError::Config("no source of randomness".into()))?;
        let now = Instant::now();
        let mut open = self.lock();
        if open.len() >= MAX_OPEN_CHALLENGES {
            open.retain(|_, issued| now.duration_since(*issued) < CHALLENGE_LIFETIME);
        }
        if open.len() >= MAX_OPEN_CHALLENGES
            && let Some(oldest) = open
                .iter()
                .min_by_key(|(_, issued)| **issued)
                .map(|(c, _)| c.clone())
        {
            open.remove(&oldest);
        }
        open.insert(challenge.clone(), now);
        Ok(challenge)
    }

    /// True once for each issued, unexpired challenge.
    pub fn take(&self, challenge: &[u8]) -> bool {
        self.lock()
            .remove(challenge)
            .is_some_and(|issued| issued.elapsed() < CHALLENGE_LIFETIME)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<Vec<u8>, Instant>> {
        // A poisoned lock still holds a valid map, and refusing every sign-in afterwards would be worse.
        self.open
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// A passkey as the Settings list shows it. Never carries the key itself.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct PasskeyRow {
    pub id: Uuid,
    pub name: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    pub last_used_at: Option<OffsetDateTime>,
}

/// What a sign-in needs to check an assertion.
#[derive(sqlx::FromRow)]
pub struct StoredPasskey {
    pub id: Uuid,
    pub user_id: Uuid,
    pub public_key: Vec<u8>,
    pub sign_count: i64,
}

pub struct PgPasskeyRepository {
    pool: PgPool,
}

impl PgPasskeyRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn list(&self, user_id: Uuid) -> Result<Vec<PasskeyRow>, AppError> {
        Ok(sqlx::query_as(
            "select id, name, created_at, last_used_at from passkeys where user_id = $1 order by created_at",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await?)
    }

    /// The ids the browser should refuse to register a second time.
    pub async fn credential_ids(&self, user_id: Uuid) -> Result<Vec<Vec<u8>>, AppError> {
        Ok(
            sqlx::query_scalar("select credential_id from passkeys where user_id = $1")
                .bind(user_id)
                .fetch_all(&self.pool)
                .await?,
        )
    }

    pub async fn add(
        &self,
        user_id: Uuid,
        name: &str,
        credential: &NewCredential,
    ) -> Result<PasskeyRow, AppError> {
        Ok(sqlx::query_as(
            "insert into passkeys (id, user_id, credential_id, public_key, sign_count, name) \
             values ($1, $2, $3, $4, $5, $6) \
             returning id, name, created_at, last_used_at",
        )
        .bind(Uuid::now_v7())
        .bind(user_id)
        .bind(&credential.credential_id)
        .bind(&credential.public_key)
        .bind(i64::from(credential.sign_count))
        .bind(name)
        .fetch_one(&self.pool)
        .await?)
    }

    pub async fn find(&self, credential_id: &[u8]) -> Result<Option<StoredPasskey>, AppError> {
        Ok(sqlx::query_as(
            "select id, user_id, public_key, sign_count from passkeys where credential_id = $1",
        )
        .bind(credential_id)
        .fetch_optional(&self.pool)
        .await?)
    }

    pub async fn record_use(&self, id: Uuid, sign_count: u32) -> Result<(), AppError> {
        sqlx::query("update passkeys set sign_count = $2, last_used_at = now() where id = $1")
            .bind(id)
            .bind(i64::from(sign_count))
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    pub async fn remove(&self, user_id: Uuid, id: Uuid) -> Result<bool, AppError> {
        let removed = sqlx::query("delete from passkeys where id = $1 and user_id = $2")
            .bind(id)
            .bind(user_id)
            .execute(&self.pool)
            .await?;
        Ok(removed.rows_affected() > 0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_challenge_works_once() {
        let challenges = Challenges::default();
        let issued = challenges.issue().unwrap();
        assert!(challenges.take(&issued));
        assert!(!challenges.take(&issued));
    }

    #[test]
    fn a_challenge_nobody_issued_is_refused() {
        assert!(!Challenges::default().take(b"made up"));
    }

    #[test]
    fn the_store_stays_bounded() {
        let challenges = Challenges::default();
        for _ in 0..MAX_OPEN_CHALLENGES + 20 {
            challenges.issue().unwrap();
        }
        assert!(challenges.lock().len() <= MAX_OPEN_CHALLENGES);
    }
}
