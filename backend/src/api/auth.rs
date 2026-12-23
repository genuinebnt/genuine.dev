//! JWT auth: login issues a token; `AuthUser` extractor guards admin routes.

use std::collections::HashSet;
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, LazyLock, RwLock};

use axum::Json;
use axum::extract::{FromRequestParts, MatchedPath, Request, State};
use axum::http::header::{CACHE_CONTROL, SET_COOKIE};
use axum::http::request::Parts;
use axum::http::{HeaderMap, HeaderValue};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::{ApiError, owner_cookie};
use crate::domain::LoginGate;
use crate::infra::login_guard::LoginGuard;
use crate::infra::ratelimit::client_ip;
use crate::infra::sessions::{Method, PgSessionRepository};

#[derive(Serialize, Deserialize)]
struct Claims {
    sub: String,
    exp: usize,
    /// Issue time. A token from before "Sign out everywhere" is older than the cutoff; one with no `iat`
    /// (issued by an earlier build) counts as the oldest.
    #[serde(default)]
    iat: i64,
    /// The sign-in this token belongs to (`sessions`), so Settings can list it and end it. Absent on a token from
    /// before sessions were recorded and on the short-lived ones the assistant mints for itself.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    sid: Option<Uuid>,
}

/// Unix second before which no token is accepted (Settings → Your account → Sign out everywhere).
/// Kept in memory for every request and in `site_settings` so a restart keeps it.
static SESSIONS_VALID_FROM: AtomicI64 = AtomicI64::new(0);

/// Sessions the owner ended from Settings. In memory for every request, like the cutoff; the `sessions` table is what
/// survives a restart (`restore_revoked_sessions`).
static REVOKED_SESSIONS: LazyLock<RwLock<HashSet<Uuid>>> = LazyLock::new(RwLock::default);

pub fn refuse_session(id: Uuid) {
    REVOKED_SESSIONS
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .insert(id);
}

fn session_is_refused(id: Uuid) -> bool {
    REVOKED_SESSIONS
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .contains(&id)
}

/// The settings key the cutoff survives restarts under.
pub const SESSIONS_VALID_FROM_KEY: &str = "sessions_valid_from";

pub fn set_sessions_valid_from(unix_seconds: i64) {
    SESSIONS_VALID_FROM.store(unix_seconds, Ordering::Release);
}

fn issued_after_cutoff(issued_at: i64, cutoff: i64) -> bool {
    issued_at >= cutoff
}

/// One day, not the 7-day window this used to run — there's no server-side session
/// store (ADR — stateless JWT auth), so a compromised token stays valid for its full
/// lifetime; the recourse is "Sign out everywhere" (a cutoff every older token fails)
/// or rotating `JWT_SECRET`. A shorter window bounds that blast radius. The editor
/// renews a still-valid token before it ends (`renew`), so a long writing session is
/// not cut off; a token that has ended cannot be renewed, only signed in again.
const TOKEN_LIFETIME: time::Duration = time::Duration::days(1);

/// A token and the unix second it stops working.
struct IssuedToken {
    jwt: String,
    ends_at: i64,
}

/// A token for the server's own calls to itself on the owner's behalf; it belongs to no sign-in.
pub fn encode_jwt(user_id: Uuid) -> Result<String, jsonwebtoken::errors::Error> {
    encode_jwt_issued_at(
        user_id,
        time::OffsetDateTime::now_utc().unix_timestamp(),
        None,
    )
    .map(|token| token.jwt)
}

/// A token for a recorded sign-in.
fn encode_session_jwt(
    user_id: Uuid,
    session_id: Uuid,
) -> Result<IssuedToken, jsonwebtoken::errors::Error> {
    encode_jwt_issued_at(
        user_id,
        time::OffsetDateTime::now_utc().unix_timestamp(),
        Some(session_id),
    )
}

/// The key tokens are signed with. An empty `JWT_SECRET` is refused, not signed with.
fn encoding_key() -> Result<EncodingKey, jsonwebtoken::errors::Error> {
    EncodingKey::from_secret(crate::config::jwt_secret().as_bytes())
}

/// The key tokens are checked with, from the same secret.
fn decoding_key() -> Result<DecodingKey, jsonwebtoken::errors::Error> {
    DecodingKey::from_secret(crate::config::jwt_secret().as_bytes())
}

fn encode_jwt_issued_at(
    user_id: Uuid,
    issued_at: i64,
    session_id: Option<Uuid>,
) -> Result<IssuedToken, jsonwebtoken::errors::Error> {
    let ends_at = (time::OffsetDateTime::now_utc() + TOKEN_LIFETIME).unix_timestamp();
    let claims = Claims {
        sub: user_id.to_string(),
        exp: ends_at as usize,
        iat: issued_at,
        sid: session_id,
    };
    let jwt = encode(&Header::default(), &claims, &encoding_key()?)?;
    Ok(IssuedToken { jwt, ends_at })
}

/// Who a valid token is for, and which recorded sign-in it belongs to.
fn decode_jwt(token: &str) -> Option<(Uuid, Option<Uuid>)> {
    let data = decode::<Claims>(token, &decoding_key().ok()?, &Validation::default()).ok()?;
    if !issued_after_cutoff(data.claims.iat, SESSIONS_VALID_FROM.load(Ordering::Acquire)) {
        return None;
    }
    if data.claims.sid.is_some_and(session_is_refused) {
        return None;
    }
    Some((Uuid::parse_str(&data.claims.sub).ok()?, data.claims.sid))
}

/// The recorded sign-in a still-valid token belongs to, for the activity marker.
pub fn session_id_from_token(token: &str) -> Option<Uuid> {
    decode_jwt(token)?.1
}

/// Who a raw token belongs to, when it is still valid.
pub fn user_id_from_token(token: &str) -> Option<Uuid> {
    decode_jwt(token).map(|(user_id, _)| user_id)
}

/// Extractor that requires the owner's sign-in: the cookie on a request from this site's pages, or a bearer token.
pub struct AuthUser {
    pub user_id: Uuid,
    /// The sign-in this request came from; `None` for a token from before sessions were recorded.
    pub session_id: Option<Uuid>,
}

impl<S: Send + Sync> FromRequestParts<S> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, ApiError> {
        let token =
            owner_cookie::token(&parts.method, &parts.headers).ok_or(ApiError::Unauthorized)?;
        let (user_id, session_id) = decode_jwt(token).ok_or(ApiError::Unauthorized)?;
        Ok(AuthUser {
            user_id,
            session_id,
        })
    }
}

/// The one sign-in check over every `/api/admin` route, in front of its handler: a new route is the owner's from the
/// day it is written, whether or not its handler remembers to ask for [`AuthUser`].
pub async fn owner_only(request: Request, next: Next) -> Result<Response, ApiError> {
    let for_the_owner = request
        .extensions()
        .get::<MatchedPath>()
        .is_some_and(|path| path.as_str().starts_with("/api/admin/"));
    let (mut parts, body) = request.into_parts();
    if for_the_owner {
        AuthUser::from_request_parts(&mut parts, &()).await?;
    }
    Ok(next.run(Request::from_parts(parts, body)).await)
}

#[derive(Deserialize)]
pub struct LoginReq {
    pub passphrase: String,
}

/// A sign-in handed to a browser. The token goes only into the cookie; the page is told when it ends, so it can offer
/// to renew, and nothing it could copy elsewhere.
pub struct SignedIn {
    token: IssuedToken,
}

impl IntoResponse for SignedIn {
    fn into_response(self) -> Response {
        let ends_at = self.token.ends_at;
        let cookie = match owner_cookie::sign_in(&self.token.jwt, TOKEN_LIFETIME.whole_seconds()) {
            Ok(cookie) => cookie,
            Err(error) => return error.into_response(),
        };
        (
            [
                (SET_COOKIE, cookie),
                (CACHE_CONTROL, HeaderValue::from_static("no-store")),
            ],
            Json(serde_json::json!({ "ends_at": ends_at })),
        )
            .into_response()
    }
}

pub async fn login(
    State(pool): State<PgPool>,
    State(guard): State<Arc<LoginGuard>>,
    headers: HeaderMap,
    Json(body): Json<LoginReq>,
) -> Result<SignedIn, ApiError> {
    let client = client_ip(&headers);
    if let LoginGate::Locked { retry_after } = guard.gate(&client) {
        return Err(ApiError::LoginLocked { retry_after });
    }
    // Verified even with no account, so a missing owner and a wrong passphrase take the
    // same time and can't be told apart.
    static DUMMY_HASH: LazyLock<String> = LazyLock::new(|| {
        crate::infra::auth::hash_password("not-a-real-password")
            .expect("hashing a fixed literal cannot fail")
    });
    let owner = crate::infra::auth::find_owner_credentials(&pool).await?;
    let verified = match &owner {
        Some((_, hash)) => crate::infra::auth::verify_password(&body.passphrase, hash),
        None => {
            let _ = crate::infra::auth::verify_password(&body.passphrase, &DUMMY_HASH);
            false
        }
    };
    let Some((id, _)) = owner.filter(|_| verified) else {
        return Err(match guard.fail(&client) {
            LoginGate::Open { attempts_left } => ApiError::LoginRefused { attempts_left },
            LoginGate::Locked { retry_after } => ApiError::LoginLocked { retry_after },
        });
    };
    guard.succeed(&client);
    open_session(&pool, &headers, id, Method::Passphrase).await
}

fn user_agent_of(headers: &HeaderMap) -> &str {
    headers
        .get(axum::http::header::USER_AGENT)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
}

/// Records a sign-in and hands it to the browser.
pub(crate) async fn open_session(
    pool: &PgPool,
    headers: &HeaderMap,
    user_id: Uuid,
    method: Method,
) -> Result<SignedIn, ApiError> {
    let session_id = PgSessionRepository::new(pool.clone())
        .open(user_id, method, user_agent_of(headers), &client_ip(headers))
        .await?;
    let token = encode_session_jwt(user_id, session_id).map_err(|_| ApiError::Internal)?;
    Ok(SignedIn { token })
}

/// Hands a signed-in owner a fresh token before the current one ends ("Stay signed in" in the editor).
/// The extractor has already refused an ended token and one from before "Sign out everywhere", so a
/// stolen token cannot be kept alive past either.
pub async fn renew(
    user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
) -> Result<SignedIn, ApiError> {
    match user.session_id {
        Some(session_id) => {
            PgSessionRepository::new(pool).touch(session_id).await?;
            let token =
                encode_session_jwt(user.user_id, session_id).map_err(|_| ApiError::Internal)?;
            Ok(SignedIn { token })
        }
        // A token from before sessions were recorded joins the list the first time it renews.
        None => open_session(&pool, &headers, user.user_id, Method::Earlier).await,
    }
}

/// Asks the signed-in owner for their passphrase again before an action that is hard to undo. A stolen but still
/// valid token is then not enough, and wrong guesses count against the same lock-out as sign-in.
pub(crate) async fn confirm_passphrase(
    pool: &PgPool,
    guard: &LoginGuard,
    headers: &HeaderMap,
    user: &AuthUser,
    passphrase: &str,
) -> Result<(), ApiError> {
    let client = format!("confirm:{}", client_ip(headers));
    if let LoginGate::Locked { retry_after } = guard.gate(&client) {
        return Err(ApiError::LoginLocked { retry_after });
    }
    let hash = crate::infra::auth::find_password_hash(pool, user.user_id)
        .await?
        .ok_or(ApiError::Unauthorized)?;
    if crate::infra::auth::verify_password(passphrase, &hash) {
        guard.succeed(&client);
        return Ok(());
    }
    Err(match guard.fail(&client) {
        LoginGate::Open { attempts_left } => ApiError::LoginRefused { attempts_left },
        LoginGate::Locked { retry_after } => ApiError::LoginLocked { retry_after },
    })
}

pub async fn me(user: AuthUser) -> Json<serde_json::Value> {
    Json(serde_json::json!({ "user_id": user.user_id.to_string() }))
}

#[derive(Deserialize)]
pub struct SignOutEverywhereReq {
    pub passphrase: String,
}

/// Ends every session, this one included, and hands this browser a fresh one. The cutoff is
/// one second ahead and the new token is stamped with it, because tokens only carry whole seconds: any
/// token issued up to now is older than the cutoff, and the new one is not.
pub async fn sign_out_everywhere(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(guard): State<Arc<LoginGuard>>,
    State(settings): State<crate::infra::cache::SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(body): Json<SignOutEverywhereReq>,
) -> Result<SignedIn, ApiError> {
    use crate::app::ports::SiteSettingsRepository;

    confirm_passphrase(&pool, &guard, &headers, &user, &body.passphrase).await?;
    let cutoff = time::OffsetDateTime::now_utc().unix_timestamp() + 1;
    settings
        .put(SESSIONS_VALID_FROM_KEY, &serde_json::json!(cutoff))
        .await?;
    set_sessions_valid_from(cutoff);
    let sessions = PgSessionRepository::new(pool.clone());
    sessions.revoke_all(user.user_id).await?;
    let session_id = sessions
        .open(
            user.user_id,
            Method::Earlier,
            user_agent_of(&headers),
            &client_ip(&headers),
        )
        .await?;
    let token = encode_jwt_issued_at(user.user_id, cutoff, Some(session_id))
        .map_err(|_| ApiError::Internal)?;
    Ok(SignedIn { token })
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
    if body.new_password.len() < crate::infra::auth::MIN_PASSWORD_LEN {
        return Err(ApiError::BadRequest(format!(
            "new password must be at least {} characters",
            crate::infra::auth::MIN_PASSWORD_LEN
        )));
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

    /// A script on the page can read a response body, so the token may be in the cookie only.
    #[tokio::test]
    async fn a_sign_in_puts_the_token_in_a_cookie_scripts_cannot_read_and_nowhere_else() {
        let token = encode_session_jwt(Uuid::now_v7(), Uuid::now_v7()).unwrap();
        let (jwt, ends_at) = (token.jwt.clone(), token.ends_at);

        let response = SignedIn { token }.into_response();

        let cookie = response.headers()[SET_COOKIE].to_str().unwrap().to_owned();
        assert!(cookie.contains(&jwt), "{cookie}");
        assert!(cookie.contains("; HttpOnly; SameSite=Strict"), "{cookie}");
        let body = axum::body::to_bytes(response.into_body(), 1024)
            .await
            .unwrap();
        assert_eq!(
            serde_json::from_slice::<serde_json::Value>(&body).unwrap(),
            serde_json::json!({ "ends_at": ends_at })
        );
    }

    #[test]
    fn encode_then_decode_round_trips_the_user_id() {
        let user_id = Uuid::now_v7();
        let token = encode_jwt(user_id).expect("encode should succeed");
        assert_eq!(decode_jwt(&token), Some((user_id, None)));
    }

    #[test]
    fn a_session_the_owner_ended_is_refused_while_its_neighbours_still_work() {
        let user_id = Uuid::now_v7();
        let (ended, kept) = (Uuid::now_v7(), Uuid::now_v7());
        let ended_token = encode_session_jwt(user_id, ended).unwrap().jwt;
        let kept_token = encode_session_jwt(user_id, kept).unwrap().jwt;
        refuse_session(ended);
        assert_eq!(decode_jwt(&ended_token), None);
        assert_eq!(decode_jwt(&kept_token), Some((user_id, Some(kept))));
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
            iat: 0,
            sid: None,
        };
        let token = encode(
            &Header::default(),
            &claims,
            &encoding_key().expect("the test secret is not empty"),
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
    fn a_token_from_before_the_cutoff_is_refused_and_one_issued_at_it_is_not() {
        assert!(!issued_after_cutoff(99, 100));
        assert!(issued_after_cutoff(100, 100));
        assert!(
            !issued_after_cutoff(0, 100),
            "a token with no issue time is the oldest"
        );
        assert!(
            issued_after_cutoff(0, 0),
            "with no cutoff every token passes"
        );
    }

    #[test]
    fn a_renewed_token_belongs_to_the_same_owner_and_outlives_the_one_it_replaces() {
        let user_id = Uuid::now_v7();
        let old = claims_of(&encode_jwt_expiring_in(user_id, time::Duration::minutes(4)));
        let renewed = claims_of(&encode_jwt(user_id).expect("encode should succeed"));
        assert_eq!(renewed.sub, user_id.to_string());
        assert!(renewed.exp > old.exp);
    }

    #[tokio::test]
    async fn an_ended_token_cannot_be_renewed() {
        let ended = encode_jwt_expiring_in(Uuid::now_v7(), time::Duration::hours(-1));
        assert_eq!(
            decode_jwt(&ended),
            None,
            "the extractor in front of renew refuses it"
        );
    }

    fn claims_of(token: &str) -> Claims {
        let validation = Validation {
            validate_exp: false,
            ..Validation::default()
        };
        decode::<Claims>(
            token,
            &decoding_key().expect("the test secret is not empty"),
            &validation,
        )
        .expect("a token this test made decodes")
        .claims
    }

    fn encode_jwt_expiring_in(user_id: Uuid, lifetime: time::Duration) -> String {
        let claims = Claims {
            sub: user_id.to_string(),
            exp: (time::OffsetDateTime::now_utc() + lifetime).unix_timestamp() as usize,
            iat: time::OffsetDateTime::now_utc().unix_timestamp(),
            sid: None,
        };
        encode(
            &Header::default(),
            &claims,
            &encoding_key().expect("the test secret is not empty"),
        )
        .expect("encode should succeed")
    }

    #[test]
    fn decode_jwt_rejects_garbage_input() {
        assert_eq!(decode_jwt("not.a.jwt"), None);
        assert_eq!(decode_jwt(""), None);
    }
}
