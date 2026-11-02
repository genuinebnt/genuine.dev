//! Password hashing (argon2) + admin user lookup/seed.

use argon2::Argon2;
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;

/// The shortest passphrase the owner can set, in the settings page and in the reset CLI alike.
pub const MIN_PASSWORD_LEN: usize = 8;

pub fn hash_password(password: &str) -> Result<String, AppError> {
    Argon2::default()
        .hash_password(password.as_bytes())
        .map(|h| h.to_string())
        .map_err(|e| AppError::Config(format!("password hash: {e}")))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    match PasswordHash::new(hash) {
        Ok(parsed) => Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok(),
        Err(_) => false,
    }
}

/// Returns `(id, password_hash)` for a username, if it exists.
/// The owner's id and passphrase hash. The site has exactly one account (seeded from
/// `ADMIN_USERNAME`/`ADMIN_PASSWORD`), so sign-in asks only for the passphrase.
pub async fn find_owner_credentials(pool: &PgPool) -> Result<Option<(Uuid, String)>, AppError> {
    let row = sqlx::query_as::<_, (Uuid, String)>(
        "select id, password_hash from users order by username limit 1",
    )
    .fetch_optional(pool)
    .await?;
    Ok(row)
}

/// Current hash for an already-authenticated user, so a password change can
/// verify the caller actually knows the old one before setting a new one.
pub async fn find_password_hash(pool: &PgPool, user_id: Uuid) -> Result<Option<String>, AppError> {
    let row = sqlx::query_as::<_, (String,)>("select password_hash from users where id = $1")
        .bind(user_id)
        .fetch_optional(pool)
        .await?;
    Ok(row.map(|(hash,)| hash))
}

pub async fn update_password(pool: &PgPool, user_id: Uuid, new_hash: &str) -> Result<(), AppError> {
    sqlx::query("update users set password_hash = $1 where id = $2")
        .bind(new_hash)
        .bind(user_id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Creates the admin user if absent.
pub async fn seed_admin(pool: &PgPool, username: &str, password: &str) -> Result<(), AppError> {
    let (count,): (i64,) = sqlx::query_as("select count(*) from users where username = $1")
        .bind(username)
        .fetch_one(pool)
        .await?;
    if count > 0 {
        return Ok(());
    }
    let hash = hash_password(password)?;
    sqlx::query("insert into users (id, username, password_hash) values ($1, $2, $3)")
        .bind(Uuid::now_v7())
        .bind(username)
        .bind(hash)
        .execute(pool)
        .await?;
    tracing::info!("seeded admin user '{username}'");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hash_then_verify_round_trips() {
        let hash = hash_password("correct horse battery staple").unwrap();
        assert!(verify_password("correct horse battery staple", &hash));
        assert!(!verify_password("wrong password", &hash));
    }
}
