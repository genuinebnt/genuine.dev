//! Comments under posts, kept in GitHub Discussions: reading a thread, signing a reader in with
//! GitHub, writing as that reader, and the owner's setup of the GitHub App.
//!
//! The server keeps no sessions. A reader's GitHub token travels in a cookie that only the server
//! can open, is `HttpOnly`, and is sent only to `/api/discussions`.

use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::header::{COOKIE, LOCATION, SET_COOKIE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use render::MarkdownRenderer;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::discussions::{PostThreads, ThreadSubject};
use crate::app::ports::{ContentRepository, DiscussionError, DiscussionHost};
use crate::domain::{
    CommentBody, Document, Person, ReactionKind, RepoName, ReturnPath, Thread, ThreadComment,
    post_path,
};
use crate::infra::agent::workflows::COMMENT_CREATED;
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::comment_threads::{self, PgThreadStore};
use crate::infra::github_app::{
    AppCredentials, AppUpdate, Github, ReaderGrant, load_app, save_app,
};
use crate::infra::github_discussions::GithubDiscussions;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::secret_box;

/// How long signed-out readers are shown the same copy of a thread.
const THREAD_FRESH_FOR: Duration = Duration::from_secs(60);
const READER_COOKIE: &str = "gh_reader";
const STATE_COOKIE: &str = "gh_state";
const COOKIE_PATH: &str = "/api/discussions";
const READER_COOKIE_SECONDS: i64 = 30 * 24 * 60 * 60;
const STATE_COOKIE_SECONDS: i64 = 10 * 60;

static RENDERER: LazyLock<MarkdownRenderer> = LazyLock::new(MarkdownRenderer::new);

/// A thread as GitHub last gave it to signed-out readers, and when. `None`: the post has no thread.
type CachedThread = (Instant, Option<Thread>);

/// What every comment request shares.
pub struct Comments {
    pub github: Github,
    /// One Discussion per post, even when two first comments arrive together.
    opening: tokio::sync::Mutex<()>,
    threads: Mutex<HashMap<(Uuid, String), CachedThread>>,
}

impl Comments {
    pub fn new(github: Github) -> Self {
        Self {
            github,
            opening: tokio::sync::Mutex::new(()),
            threads: Mutex::new(HashMap::new()),
        }
    }

    fn cached(&self, key: &(Uuid, String)) -> Option<Option<Thread>> {
        let threads = self.threads.lock().unwrap_or_else(|held| held.into_inner());
        threads
            .get(key)
            .filter(|(read, _)| read.elapsed() < THREAD_FRESH_FOR)
            .map(|(_, thread)| thread.clone())
    }

    fn keep(&self, key: (Uuid, String), thread: Option<Thread>) {
        let mut threads = self.threads.lock().unwrap_or_else(|held| held.into_inner());
        threads.insert(key, (Instant::now(), thread));
    }

    /// After any write through the site, so nobody is shown the thread as it was before.
    fn forget_threads(&self) {
        self.threads
            .lock()
            .unwrap_or_else(|held| held.into_inner())
            .clear();
    }
}

pub type SharedComments = Arc<Comments>;

/// Everything needed for comments to work: switched on, a repository chosen and the App saved.
pub struct Setup {
    pub repo: RepoName,
    pub app: AppCredentials,
}

pub async fn setup(settings: &SharedSiteSettingsRepo) -> Result<Option<Setup>, ApiError> {
    let profile = crate::api::profile::load(settings).await?;
    if !profile.comments_enabled {
        return Ok(None);
    }
    let Some(repo) = profile.discussions_repo else {
        return Ok(None);
    };
    let Some(app) = load_app(settings.as_ref()).await?.credentials()? else {
        return Ok(None);
    };
    Ok(Some(Setup {
        repo: RepoName::parse(&repo).map_err(crate::error::AppError::from)?,
        app,
    }))
}

impl From<DiscussionError> for ApiError {
    fn from(err: DiscussionError) -> Self {
        match err {
            DiscussionError::SignedOut => ApiError::Unauthorized,
            DiscussionError::ThreadGone => ApiError::Conflict(err.to_string()),
            DiscussionError::Refused(message) => ApiError::BadRequest(message),
            DiscussionError::Unreachable => ApiError::Unavailable(err.to_string()),
            DiscussionError::Server(err) => err.into(),
        }
    }
}

// ── the reader's sign-in ─────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ReaderSession {
    login: String,
    url: String,
    access_token: String,
    expires_at: Option<i64>,
    refresh_token: Option<String>,
}

impl ReaderSession {
    fn new(person: Person, grant: ReaderGrant) -> Self {
        Self {
            login: person.login,
            url: person.url,
            access_token: grant.access_token,
            expires_at: grant.expires_at,
            refresh_token: grant.refresh_token,
        }
    }

    fn person(&self) -> Person {
        Person {
            login: self.login.clone(),
            url: self.url.clone(),
        }
    }
}

/// The signed-in reader, and the cookie to send back when their token had to be renewed.
struct Reader {
    session: ReaderSession,
    renewed: Option<HeaderValue>,
}

fn cookie<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|line| line.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(key, _)| *key == name)
        .map(|(_, value)| value)
}

fn set_cookie(name: &str, value: &str, max_age: i64) -> Result<HeaderValue, ApiError> {
    let secure = if crate::config::site_url().starts_with("https://") {
        "; Secure"
    } else {
        ""
    };
    HeaderValue::from_str(&format!(
        "{name}={value}; Path={COOKIE_PATH}; Max-Age={max_age}; HttpOnly; SameSite=Lax{secure}"
    ))
    .map_err(|_| ApiError::Internal)
}

fn sealed_cookie(
    name: &str,
    value: &impl Serialize,
    max_age: i64,
) -> Result<HeaderValue, ApiError> {
    let json = serde_json::to_string(value).map_err(|_| ApiError::Internal)?;
    set_cookie(name, &secret_box::seal(&json)?, max_age)
}

fn open_cookie<T: for<'de> Deserialize<'de>>(headers: &HeaderMap, name: &str) -> Option<T> {
    let json = secret_box::open(cookie(headers, name)?).ok()?;
    serde_json::from_str(&json).ok()
}

/// The reader behind the request, their token renewed when it has run out. A sign-in that cannot
/// be renewed counts as signed out.
async fn reader(comments: &Comments, app: &AppCredentials, headers: &HeaderMap) -> Option<Reader> {
    let mut session: ReaderSession = open_cookie(headers, READER_COOKIE)?;
    let soon = OffsetDateTime::now_utc().unix_timestamp() + 60;
    if session.expires_at.is_none_or(|expires| expires > soon) {
        return Some(Reader {
            session,
            renewed: None,
        });
    }
    let grant = comments
        .github
        .refresh(app, session.refresh_token.as_deref()?)
        .await
        .ok()?;
    session.access_token = grant.access_token;
    session.expires_at = grant.expires_at;
    session.refresh_token = grant.refresh_token;
    let renewed = sealed_cookie(READER_COOKIE, &session, READER_COOKIE_SECONDS).ok();
    Some(Reader { session, renewed })
}

fn with_cookie(mut response: Response, cookie: Option<HeaderValue>) -> Response {
    if let Some(cookie) = cookie {
        response.headers_mut().append(SET_COOKIE, cookie);
    }
    response
}

// ── what the page shows ──────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct ReactionOut {
    kind: ReactionKind,
    count: u32,
    mine: bool,
}

#[derive(Serialize)]
pub struct CommentOut {
    id: String,
    author: Option<Person>,
    /// Written by the owner of the repository, who is the author of the site.
    is_owner: bool,
    /// Safe HTML from our own renderer; GitHub's HTML is never passed on.
    html: String,
    /// Sent only to someone who may edit the comment.
    #[serde(skip_serializing_if = "Option::is_none")]
    markdown: Option<String>,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
    url: String,
    upvotes: u32,
    reactions: Vec<ReactionOut>,
    can_edit: bool,
    can_delete: bool,
    removed: bool,
    replies: Vec<CommentOut>,
}

fn comment_out(comment: ThreadComment, owner: &str) -> CommentOut {
    CommentOut {
        is_owner: comment
            .author
            .as_ref()
            .is_some_and(|author| author.login.eq_ignore_ascii_case(owner)),
        html: RENDERER.render_comment(&comment.markdown),
        markdown: comment.can_edit.then_some(comment.markdown),
        id: comment.id,
        author: comment.author,
        created_at: comment.created_at,
        url: comment.url,
        upvotes: comment.upvotes,
        reactions: comment
            .reactions
            .into_iter()
            .map(|reaction| ReactionOut {
                kind: reaction.kind,
                count: reaction.count,
                mine: reaction.mine,
            })
            .collect(),
        can_edit: comment.can_edit,
        can_delete: comment.can_delete,
        removed: comment.removed,
        replies: comment
            .replies
            .into_iter()
            .map(|reply| comment_out(reply, owner))
            .collect(),
    }
}

#[derive(Serialize)]
pub struct ThreadOut {
    url: String,
    locked: bool,
    /// Comments and replies readers can read here.
    total: usize,
    /// GitHub holds more than the page fetched.
    more: bool,
    comments: Vec<CommentOut>,
}

fn thread_out(thread: Thread, owner: &str) -> ThreadOut {
    ThreadOut {
        total: thread.readable(),
        more: thread.total_top_level as usize > thread.comments.len(),
        url: thread.url,
        locked: thread.locked,
        comments: thread
            .comments
            .into_iter()
            .map(|comment| comment_out(comment, owner))
            .collect(),
    }
}

#[derive(Serialize)]
pub struct DiscussionView {
    /// `false` when comments are switched off or not set up: the page shows nothing.
    enabled: bool,
    viewer: Option<Person>,
    thread: Option<ThreadOut>,
}

async fn published(content: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = crate::api::parse_slug_or_404(slug)?;
    content
        .get_published_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)
}

fn threads<'a, H: DiscussionHost>(
    comments: &'a Comments,
    host: &'a H,
    store: &'a PgThreadStore<'a>,
    repo: &'a RepoName,
) -> PostThreads<'a, H, PgThreadStore<'a>> {
    PostThreads {
        host,
        store,
        repo,
        opening: &comments.opening,
    }
}

pub async fn view(
    State(pool): State<PgPool>,
    State(comments): State<SharedComments>,
    State(content): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let doc = published(&content, &slug).await?;
    let Some(Setup { repo, app }) = setup(&settings).await? else {
        return Ok(Json(DiscussionView {
            enabled: false,
            viewer: None,
            thread: None,
        })
        .into_response());
    };
    let host = GithubDiscussions {
        github: &comments.github,
        app: &app,
    };
    let store = PgThreadStore(&pool);
    let threads = threads(&comments, &host, &store, &repo);
    let key = (doc.id, repo.to_string());

    let mut viewer = None;
    let mut cookie = None;
    let mut thread = None;
    if let Some(reader) = reader(&comments, &app, &headers).await {
        cookie = reader.renewed;
        match threads
            .read(doc.id, Some(&reader.session.access_token))
            .await
        {
            Ok(read) => {
                viewer = Some(reader.session.person());
                thread = Some(read);
            }
            // The reader revoked the site on GitHub: show the page as signed out.
            Err(DiscussionError::SignedOut) => {
                cookie = Some(set_cookie(READER_COOKIE, "", 0)?);
            }
            Err(err) => return Err(err.into()),
        }
    }
    let thread = match thread {
        Some(thread) => thread,
        None => match comments.cached(&key) {
            Some(cached) => cached,
            None => {
                let read = threads.read(doc.id, None).await?;
                comments.keep(key, read.clone());
                read
            }
        },
    };
    let view = DiscussionView {
        enabled: true,
        viewer,
        thread: thread.map(|thread| thread_out(thread, repo.owner())),
    };
    Ok(with_cookie(Json(view).into_response(), cookie))
}

// ── writing as the reader ────────────────────────────────────────────────────

/// The request's setup and signed-in reader, after the per-address limit every write shares.
async fn writer(
    comments: &Comments,
    settings: &SharedSiteSettingsRepo,
    limiter: &RateLimiter,
    headers: &HeaderMap,
) -> Result<(Setup, Reader), ApiError> {
    limiter
        .check(
            &format!("discussion:{}", client_ip(headers)),
            30,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let setup = setup(settings).await?.ok_or(ApiError::NotFound)?;
    let reader = reader(comments, &setup.app, headers)
        .await
        .ok_or(ApiError::Unauthorized)?;
    Ok((setup, reader))
}

fn done(comments: &Comments, renewed: Option<HeaderValue>) -> Response {
    comments.forget_threads();
    with_cookie(StatusCode::NO_CONTENT.into_response(), renewed)
}

#[derive(Deserialize)]
pub struct CommentIn {
    body: String,
    /// The top-level comment this answers.
    #[serde(default)]
    reply_to: Option<String>,
}

#[allow(clippy::too_many_arguments)]
pub async fn comment(
    State(pool): State<PgPool>,
    State(comments): State<SharedComments>,
    State(content): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    State(hub): State<NotificationHub>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(input): Json<CommentIn>,
) -> Result<Response, ApiError> {
    let (Setup { repo, app }, reader) = writer(&comments, &settings, &limiter, &headers).await?;
    let body = CommentBody::parse(&input.body).map_err(crate::error::AppError::from)?;
    let doc = published(&content, &slug).await?;
    let host = GithubDiscussions {
        github: &comments.github,
        app: &app,
    };
    let store = PgThreadStore(&pool);
    let url = format!(
        "{}{}",
        crate::config::site_url().trim_end_matches('/'),
        post_path(doc.slug.as_str())
    );
    let subject = ThreadSubject {
        document_id: doc.id,
        title: &doc.title,
        url: &url,
    };
    threads(&comments, &host, &store, &repo)
        .comment(
            &reader.session.access_token,
            &subject,
            input.reply_to.as_deref(),
            &body,
        )
        .await?;

    // The comment is on GitHub now; what follows must not report it as failed.
    if let Err(err) = comment_threads::count_comment(&pool).await {
        tracing::warn!("could not count the comment: {err}");
    }
    let told = crate::infra::events::append(
        &pool,
        COMMENT_CREATED,
        Some(doc.id),
        json!({ "document_id": doc.id, "name": reader.session.login, "body": body.as_str() }),
    )
    .await;
    if let Err(err) = told {
        tracing::warn!("could not record the comment event: {err}");
    }
    if !reader.session.login.eq_ignore_ascii_case(repo.owner()) {
        let told = insert_notification(
            &PgNotificationRepository::new(pool),
            &hub,
            "comment",
            &format!("{} commented on {}", reader.session.login, doc.title),
            "On GitHub Discussions",
            Some(&format!("{}#comments", post_path(doc.slug.as_str()))),
            Some(doc.slug.as_str()),
        )
        .await;
        if let Err(err) = told {
            tracing::warn!("could not record the comment notification: {err}");
        }
    }
    Ok(done(&comments, reader.renewed))
}

#[derive(Deserialize)]
pub struct EditIn {
    body: String,
}

pub async fn edit(
    State(pool): State<PgPool>,
    State(comments): State<SharedComments>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(input): Json<EditIn>,
) -> Result<Response, ApiError> {
    let (Setup { repo, app }, reader) = writer(&comments, &settings, &limiter, &headers).await?;
    let body = CommentBody::parse(&input.body).map_err(crate::error::AppError::from)?;
    let host = GithubDiscussions {
        github: &comments.github,
        app: &app,
    };
    let store = PgThreadStore(&pool);
    threads(&comments, &host, &store, &repo)
        .edit(&reader.session.access_token, &id, &body)
        .await?;
    Ok(done(&comments, reader.renewed))
}

pub async fn delete(
    State(pool): State<PgPool>,
    State(comments): State<SharedComments>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let (Setup { repo, app }, reader) = writer(&comments, &settings, &limiter, &headers).await?;
    let host = GithubDiscussions {
        github: &comments.github,
        app: &app,
    };
    let store = PgThreadStore(&pool);
    threads(&comments, &host, &store, &repo)
        .delete(&reader.session.access_token, &id)
        .await?;
    Ok(done(&comments, reader.renewed))
}

#[derive(Deserialize)]
pub struct ReactionIn {
    comment_id: String,
    kind: ReactionKind,
    on: bool,
}

pub async fn react(
    State(pool): State<PgPool>,
    State(comments): State<SharedComments>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(input): Json<ReactionIn>,
) -> Result<Response, ApiError> {
    let (Setup { repo, app }, reader) = writer(&comments, &settings, &limiter, &headers).await?;
    let host = GithubDiscussions {
        github: &comments.github,
        app: &app,
    };
    let store = PgThreadStore(&pool);
    threads(&comments, &host, &store, &repo)
        .react(
            &reader.session.access_token,
            &input.comment_id,
            input.kind,
            input.on,
        )
        .await?;
    Ok(done(&comments, reader.renewed))
}

#[derive(Deserialize)]
pub struct PreviewIn {
    body: String,
}

#[derive(Serialize)]
pub struct PreviewOut {
    html: String,
}

/// What a comment will look like, for the form's Preview tab. Public, so it is limited.
pub async fn preview(
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(input): Json<PreviewIn>,
) -> Result<Json<PreviewOut>, ApiError> {
    limiter
        .check(
            &format!("comment-preview:{}", client_ip(&headers)),
            60,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let text = input.body.trim();
    if text.len() > crate::domain::MAX_COMMENT_BYTES {
        return Err(ApiError::BadRequest("that comment is too long".into()));
    }
    Ok(Json(PreviewOut {
        html: RENDERER.render_comment(text),
    }))
}

// ── signing in ───────────────────────────────────────────────────────────────

#[derive(Serialize, Deserialize)]
struct SignInState {
    nonce: Uuid,
    return_to: String,
    started: i64,
}

#[derive(Deserialize)]
pub struct SignInQuery {
    #[serde(rename = "return", default)]
    return_to: String,
}

fn redirect(to: &str, cookies: Vec<HeaderValue>) -> Result<Response, ApiError> {
    let location = HeaderValue::from_str(to).map_err(|_| ApiError::Internal)?;
    let mut response = (StatusCode::SEE_OTHER, [(LOCATION, location)]).into_response();
    for cookie in cookies {
        response.headers_mut().append(SET_COOKIE, cookie);
    }
    Ok(response)
}

/// Back on the page the reader came from, at its comments.
fn back_to(return_to: &ReturnPath) -> String {
    let path = return_to.as_str().split('#').next().unwrap_or("/");
    format!(
        "{}{path}#comments",
        crate::config::site_url().trim_end_matches('/')
    )
}

pub async fn sign_in(
    State(comments): State<SharedComments>,
    State(settings): State<SharedSiteSettingsRepo>,
    Query(query): Query<SignInQuery>,
) -> Result<Response, ApiError> {
    let setup = setup(&settings).await?.ok_or(ApiError::NotFound)?;
    let state = SignInState {
        nonce: Uuid::new_v4(),
        return_to: ReturnPath::parse(&query.return_to).as_str().to_owned(),
        started: OffsetDateTime::now_utc().unix_timestamp(),
    };
    let cookie = sealed_cookie(STATE_COOKIE, &state, STATE_COOKIE_SECONDS)?;
    redirect(
        &comments
            .github
            .sign_in_url(&setup.app.client_id, &state.nonce.to_string()),
        vec![cookie],
    )
}

#[derive(Deserialize)]
pub struct CallbackQuery {
    #[serde(default)]
    code: Option<String>,
    #[serde(default)]
    state: Option<String>,
}

/// Where GitHub sends the reader back. A refusal there returns them to the post, still signed out.
pub async fn callback(
    State(comments): State<SharedComments>,
    State(settings): State<SharedSiteSettingsRepo>,
    Query(query): Query<CallbackQuery>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let setup = setup(&settings).await?.ok_or(ApiError::NotFound)?;
    // The state cookie proves this browser started the sign-in, so nobody can be signed in as
    // someone else by following a link.
    let started: Option<SignInState> = open_cookie(&headers, STATE_COOKIE);
    let fresh = OffsetDateTime::now_utc().unix_timestamp() - STATE_COOKIE_SECONDS;
    let Some(started) = started.filter(|started| {
        started.started >= fresh && query.state.as_deref() == Some(&started.nonce.to_string())
    }) else {
        return Err(ApiError::BadRequest(
            "that sign-in has expired; go back to the post and try again".into(),
        ));
    };
    let back = back_to(&ReturnPath::parse(&started.return_to));
    let spent = set_cookie(STATE_COOKIE, "", 0)?;
    let Some(code) = query.code else {
        return redirect(&back, vec![spent]);
    };
    let grant = comments.github.exchange_code(&setup.app, &code).await?;
    let person = comments.github.viewer(&grant.access_token).await?;
    let session = sealed_cookie(
        READER_COOKIE,
        &ReaderSession::new(person, grant),
        READER_COOKIE_SECONDS,
    )?;
    redirect(&back, vec![session, spent])
}

pub async fn sign_out() -> Result<Response, ApiError> {
    Ok(with_cookie(
        StatusCode::NO_CONTENT.into_response(),
        Some(set_cookie(READER_COOKIE, "", 0)?),
    ))
}

// ── the owner's setup ────────────────────────────────────────────────────────

/// The saved App, without its secrets.
#[derive(Serialize)]
pub struct AppOut {
    client_id: String,
    secret_hint: Option<String>,
    has_private_key: bool,
    /// The address to give the App on GitHub.
    callback_url: String,
}

async fn app_out(settings: &SharedSiteSettingsRepo) -> Result<AppOut, ApiError> {
    let app = load_app(settings.as_ref()).await?;
    Ok(AppOut {
        has_private_key: app.has_private_key(),
        client_id: app.client_id,
        secret_hint: app.secret_hint,
        callback_url: format!(
            "{}{COOKIE_PATH}/callback",
            crate::config::site_url().trim_end_matches('/')
        ),
    })
}

pub async fn app(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<AppOut>, ApiError> {
    Ok(Json(app_out(&settings).await?))
}

pub async fn put_app(
    _user: AuthUser,
    State(comments): State<SharedComments>,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(update): Json<AppUpdate>,
) -> Result<Json<AppOut>, ApiError> {
    let next = load_app(settings.as_ref()).await?.apply(update)?;
    save_app(settings.as_ref(), &next).await?;
    comments.forget_threads();
    Ok(Json(app_out(&settings).await?))
}

#[derive(Serialize)]
pub struct CheckOut {
    category: String,
}

/// Asks GitHub whether the saved App can hold comments in the chosen repository.
pub async fn check(
    _user: AuthUser,
    State(comments): State<SharedComments>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<CheckOut>, ApiError> {
    let profile = crate::api::profile::load(&settings).await?;
    let repo = profile
        .discussions_repo
        .ok_or_else(|| ApiError::BadRequest("save the repository first".into()))?;
    let repo = RepoName::parse(&repo).map_err(crate::error::AppError::from)?;
    let app = load_app(settings.as_ref())
        .await?
        .credentials()?
        .ok_or_else(|| {
            ApiError::BadRequest("save the client ID, secret and private key first".into())
        })?;
    let host = GithubDiscussions {
        github: &comments.github,
        app: &app,
    };
    Ok(Json(CheckOut {
        category: host.check(&repo).await?,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_one_cookie_out_of_several() {
        let mut headers = HeaderMap::new();
        headers.insert(
            COOKIE,
            HeaderValue::from_static("a=1; gh_reader=sealed:v1:x+y/z=; b=2"),
        );

        assert_eq!(cookie(&headers, "gh_reader"), Some("sealed:v1:x+y/z="));
        assert_eq!(cookie(&headers, "missing"), None);
    }
}
