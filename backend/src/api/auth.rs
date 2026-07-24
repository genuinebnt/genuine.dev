//! JWT auth: login issues a token; `AuthUser` extractor guards admin routes.

use std::sync::{Arc, LazyLock};
use std::time::Duration as StdDuration;

use axum::Json;
use axum::extract::{FromRequestParts, State};
use axum::http::HeaderMap;
use axum::http::request::Parts;
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::infra::ratelimit::{RateLimiter, client_ip};

#[derive(Serialize, Deserialize)]
struct Claims {
    sub: String,
    exp: usize,
}

/// One day, not the 7-day window this used to run — there's no logout/revocation
/// path (no server-side session store, by design: ADR — stateless JWT auth), so
/// a compromised token stays valid for its full lifetime with the only recourse
/// being rotating `JWT_SECRET`, which invalidates every session at once. A
/// shorter window bounds that blast radius without adding a refresh flow.
const TOKEN_LIFETIME: time::Duration = time::Duration::days(1);

pub fn encode_jwt(user_id: Uuid) -> Result<String, jsonwebtoken::errors::Error> {
    let exp = (time::OffsetDateTime::now_utc() + TOKEN_LIFETIME).unix_timestamp() as usize;
    let claims = Claims {
        sub: user_id.to_string(),
        exp,
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(crate::config::jwt_secret().as_bytes()),
    )
}

fn decode_jwt(token: &str) -> Option<Uuid> {
    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(crate::config::jwt_secret().as_bytes()),
        &Validation::default(),
    )
    .ok()?;
    Uuid::parse_str(&data.claims.sub).ok()
}

/// Validates a raw JWT string (query param or Bearer prefix stripped by caller).
pub fn user_id_from_token(token: &str) -> Option<Uuid> {
    decode_jwt(token)
}

/// Extractor that requires a valid `Authorization: Bearer <jwt>`.
pub struct AuthUser {
    pub user_id: Uuid,
}

impl<S: Send + Sync> FromRequestParts<S> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, ApiError> {
        let token = parts
            .headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|h| h.to_str().ok())
            .and_then(|h| h.strip_prefix("Bearer "))
            .ok_or(ApiError::Unauthorized)?;
        let user_id = decode_jwt(token).ok_or(ApiError::Unauthorized)?;
        Ok(AuthUser { user_id })
    }
}

#[derive(Deserialize)]
pub struct LoginReq {
    pub username: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct TokenResp {
    pub token: String,
}

#[tracing::instrument(skip_all, fields(username = %body.username))]
pub async fn login(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<LoginReq>,
) -> Result<Json<TokenResp>, ApiError> {
    // The one endpoint guarding the single admin credential — every other
    // public write route already sits behind this same limiter.
    if !limiter.allow(
        &format!("login:{}", client_ip(&headers)),
        5,
        StdDuration::from_secs(60),
    ) {
        return Err(ApiError::TooManyRequests);
    }
    // A fixed Argon2 hash to verify against for an unknown username, so a login attempt
    // takes roughly the same time whether or not the username exists — otherwise the
    // near-instant DB miss vs. the tens-of-milliseconds Argon2 verify is a timing
    // side-channel an attacker can use to enumerate valid usernames.
    static DUMMY_HASH: LazyLock<String> = LazyLock::new(|| {
        crate::infra::auth::hash_password("not-a-real-password")
            .expect("hashing a fixed literal cannot fail")
    });

    let creds = crate::infra::auth::find_credentials(&pool, &body.username).await?;
    let id = match creds {
        Some((id, hash)) => {
            if !crate::infra::auth::verify_password(&body.password, &hash) {
                return Err(ApiError::Unauthorized);
            }
            id
        }
        None => {
            let _ = crate::infra::auth::verify_password(&body.password, &DUMMY_HASH);
            return Err(ApiError::Unauthorized);
        }
    };
    let token = encode_jwt(id).map_err(|_| ApiError::Internal)?;
    Ok(Json(TokenResp { token }))
}

pub async fn me(user: AuthUser) -> Json<serde_json::Value> {
    Json(serde_json::json!({ "user_id": user.user_id.to_string() }))
}

#[derive(Deserialize)]
pub struct ChangePasswordReq {
    pub current_password: String,
    pub new_password: String,
}

/// Requires the current password, not just a valid JWT — a stolen-but-live
/// token shouldn't be enough to lock the real owner out.
pub async fn change_password(
    user: AuthUser,
    State(pool): State<PgPool>,
    Json(body): Json<ChangePasswordReq>,
) -> Result<axum::http::StatusCode, ApiError> {
    if body.new_password.len() < 8 {
        return Err(ApiError::BadRequest(
            "new password must be at least 8 characters".to_owned(),
        ));
    }
    let hash = crate::infra::auth::find_password_hash(&pool, user.user_id)
        .await?
        .ok_or(ApiError::Unauthorized)?;
    if !crate::infra::auth::verify_password(&body.current_password, &hash) {
        return Err(ApiError::Unauthorized);
    }
    let new_hash = crate::infra::auth::hash_password(&body.new_password)?;
    crate::infra::auth::update_password(&pool, user.user_id, &new_hash).await?;
    Ok(axum::http::StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encode_then_decode_round_trips_the_user_id() {
        let user_id = Uuid::now_v7();
        let token = encode_jwt(user_id).expect("encode should succeed");
        assert_eq!(decode_jwt(&token), Some(user_id));
    }

    /// The actual security property `AuthUser` relies on: a token past its
    /// `exp` must not decode successfully just because the signature is valid.
    #[test]
    fn decode_jwt_rejects_an_expired_token() {
        let exp =
            (time::OffsetDateTime::now_utc() - time::Duration::hours(1)).unix_timestamp() as usize;
        let claims = Claims {
            sub: Uuid::now_v7().to_string(),
            exp,
        };
        let token = encode(
            &Header::default(),
            &claims,
            &EncodingKey::from_secret(crate::config::jwt_secret().as_bytes()),
        )
        .expect("encode should succeed");
        assert_eq!(decode_jwt(&token), None);
    }

    /// A single flipped character anywhere in the token (payload or
    /// signature) must invalidate the signature check — this is what stops a
    /// caller from forging or altering claims without knowing `JWT_SECRET`.
    #[test]
    fn decode_jwt_rejects_a_tampered_token() {
        let user_id = Uuid::now_v7();
        let token = encode_jwt(user_id).expect("encode should succeed");
        let mut tampered = token.into_bytes();
        let last = tampered.len() - 1;
        tampered[last] = if tampered[last] == b'A' { b'B' } else { b'A' };
        let tampered = String::from_utf8(tampered).unwrap();
        assert_eq!(decode_jwt(&tampered), None);
    }

    #[test]
    fn decode_jwt_rejects_garbage_input() {
        assert_eq!(decode_jwt("not.a.jwt"), None);
        assert_eq!(decode_jwt(""), None);
    }
}
