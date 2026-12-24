//! Passkeys (board 31, M256 with M207): the owner adds them in Settings → Your account and signs in
//! with one from the sign-in page. A passkey is a second way in, never a way around the passphrase:
//! adding one asks for the passphrase, and sign-in failures count against the same lock-out.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::{AuthUser, SignedIn, confirm_passphrase, open_session};
use crate::domain::LoginGate;
use crate::infra::login_guard::LoginGuard;
use crate::infra::newsletter;
use crate::infra::passkeys::{Challenges, PasskeyRow, PgPasskeyRepository};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::sessions::Method;
use crate::infra::webauthn::{self, RelyingParty};

/// How long the browser's prompt may stay open, in milliseconds.
const PROMPT_TIMEOUT_MS: u32 = 120_000;
const MAX_NAME_LEN: usize = 60;

fn relying_party() -> Result<RelyingParty, ApiError> {
    RelyingParty::from_site_url(&crate::config::site_url()).ok_or(ApiError::Internal)
}

fn decode(field: &str) -> Result<Vec<u8>, ApiError> {
    URL_SAFE_NO_PAD
        .decode(field.as_bytes())
        .map_err(|_| ApiError::BadRequest("that is not what a browser sends".to_owned()))
}

#[derive(Deserialize)]
pub struct StartRegistration {
    /// Adding a way in needs the passphrase again, so a stolen session cannot plant one that outlives it.
    passphrase: String,
}

/// What `navigator.credentials.create` needs, once the passphrase is confirmed.
pub async fn registration_options(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(guard): State<Arc<LoginGuard>>,
    State(challenges): State<Arc<Challenges>>,
    headers: HeaderMap,
    Json(body): Json<StartRegistration>,
) -> Result<Json<Value>, ApiError> {
    confirm_passphrase(&pool, &guard, &headers, &user, &body.passphrase).await?;
    let rp = relying_party()?;
    let username: String = sqlx::query_scalar("select username from users where id = $1")
        .bind(user.user_id)
        .fetch_one(&pool)
        .await
        .map_err(|_| ApiError::Internal)?;
    let already = PgPasskeyRepository::new(pool.clone())
        .credential_ids(user.user_id)
        .await?;
    let challenge = challenges.issue()?;
    Ok(Json(json!({
        "challenge": URL_SAFE_NO_PAD.encode(challenge),
        "rp": { "id": rp.id, "name": newsletter::site(&pool).await?.name },
        "user": {
            "id": URL_SAFE_NO_PAD.encode(user.user_id.as_bytes()),
            "name": username,
            "displayName": username,
        },
        "pubKeyCredParams": [{ "type": "public-key", "alg": -7 }],
        "excludeCredentials": already
            .iter()
            .map(|id| json!({ "type": "public-key", "id": URL_SAFE_NO_PAD.encode(id) }))
            .collect::<Vec<_>>(),
        // A discoverable, user-verified key is what lets the sign-in page ask for "a passkey" without a username.
        "authenticatorSelection": { "residentKey": "required", "userVerification": "required" },
        "attestation": "none",
        "timeout": PROMPT_TIMEOUT_MS,
    })))
}

#[derive(Deserialize)]
pub struct Register {
    name: String,
    client_data_json: String,
    attestation_object: String,
}

pub async fn register(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(challenges): State<Arc<Challenges>>,
    Json(body): Json<Register>,
) -> Result<Json<PasskeyRow>, ApiError> {
    let credential = webauthn::verify_registration(
        &relying_party()?,
        &decode(&body.client_data_json)?,
        &decode(&body.attestation_object)?,
        |challenge| challenges.take(challenge),
    )
    .map_err(|reason| {
        tracing::warn!("passkey registration refused: {reason}");
        ApiError::BadRequest("the browser's answer was not accepted; try again".to_owned())
    })?;
    let name = body.name.trim();
    let name = if name.is_empty() { "Passkey" } else { name };
    let name: String = name.chars().take(MAX_NAME_LEN).collect();
    let row = PgPasskeyRepository::new(pool)
        .add(user.user_id, &name, &credential)
        .await
        .map_err(|_| ApiError::Conflict("this passkey is already added".to_owned()))?;
    Ok(Json(row))
}

pub async fn list(
    user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<PasskeyRow>>, ApiError> {
    Ok(Json(
        PgPasskeyRepository::new(pool).list(user.user_id).await?,
    ))
}

pub async fn remove(
    user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if PgPasskeyRepository::new(pool)
        .remove(user.user_id, id)
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// What `navigator.credentials.get` needs. Public, and says nothing about which passkeys exist:
/// the browser offers whichever it holds for this site.
pub async fn sign_in_options(
    State(challenges): State<Arc<Challenges>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    limiter
        .check(
            &format!("passkey-options:{}", client_ip(&headers)),
            20,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let rp = relying_party()?;
    Ok(Json(json!({
        "challenge": URL_SAFE_NO_PAD.encode(challenges.issue()?),
        "rpId": rp.id,
        "userVerification": "required",
        "timeout": PROMPT_TIMEOUT_MS,
    })))
}

#[derive(Deserialize)]
pub struct SignIn {
    credential_id: String,
    client_data_json: String,
    authenticator_data: String,
    signature: String,
}

pub async fn sign_in(
    State(pool): State<PgPool>,
    State(guard): State<Arc<LoginGuard>>,
    State(challenges): State<Arc<Challenges>>,
    headers: HeaderMap,
    Json(body): Json<SignIn>,
) -> Result<SignedIn, ApiError> {
    // Counted apart from the passphrase: whoever locks that by guessing from the owner's own
    // network leaves them this way in.
    let client = format!("passkey:{}", client_ip(&headers));
    if let LoginGate::Locked { retry_after } = guard.gate(&client) {
        return Err(ApiError::LoginLocked { retry_after });
    }
    let refused = || match guard.fail(&client) {
        LoginGate::Open { .. } => ApiError::Unauthorized,
        LoginGate::Locked { retry_after } => ApiError::LoginLocked { retry_after },
    };
    let passkeys = PgPasskeyRepository::new(pool.clone());
    let Some(stored) = passkeys.find(&decode(&body.credential_id)?).await? else {
        return Err(refused());
    };
    let stored_count = u32::try_from(stored.sign_count).unwrap_or(u32::MAX);
    let new_count = webauthn::verify_assertion(
        &relying_party()?,
        &stored.public_key,
        stored_count,
        &decode(&body.client_data_json)?,
        &decode(&body.authenticator_data)?,
        &decode(&body.signature)?,
        |challenge| challenges.take(challenge),
    )
    .map_err(|reason| {
        tracing::warn!("passkey sign-in refused: {reason}");
        refused()
    })?;
    passkeys.record_use(stored.id, new_count).await?;
    guard.succeed(&client);
    open_session(&pool, &headers, stored.user_id, Method::Passkey).await
}
