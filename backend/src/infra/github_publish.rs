//! Publishes the owner's published posts to one public GitHub repository (ADR-100).
//!
//! The site stays the source of truth. A worker rebuilds the whole desired file tree from the
//! database after any content change and commits only the difference, so a sync is idempotent
//! and a missed trigger heals on the next one.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::{Mutex, Notify};
use uuid::Uuid;

use crate::app::github_mirror::{
    self, CommitRef, DiscussionLinks, FileChange, License, MirrorInput, MirrorMode, MirrorRemote,
    SyncOutcome,
};
use crate::app::ports::{ContentRepository, SiteSettingsRepository};
use crate::domain::Document;
use crate::domain::SiteProfile;
use crate::error::AppError;
use crate::infra::cache::SharedContentRepo;
use crate::infra::github_repo::{self, GithubRepoClient};
use crate::infra::jobs::{JobRow, OwnRun};
use crate::infra::repo::PgSiteSettingsRepository;
use crate::infra::{discussions, secret_box};

const SETTINGS_KEY: &str = "github_publish";
/// Changes arriving in a burst (an editor autosave, a scheduled batch) become one commit.
const DEBOUNCE: Duration = Duration::from_secs(5);
/// Names the mirror among the background jobs.
pub const JOB_KEY: &str = "github_publish";
/// Safety net for a trigger lost while GitHub was unreachable.
const RESYNC_EVERY: Duration = Duration::from_secs(15 * 60);
/// What the `documents.origin` column holds for posts the owner wrote, as opposed to the seed.
const OWNER_ORIGIN: &str = "owner";

/// Saved in `site_settings`. The token is sealed and never leaves the server.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublishSettings {
    #[serde(default)]
    pub repo: String,
    #[serde(default)]
    token_sealed: Option<String>,
    /// Last four characters, so Settings can show which token is stored.
    #[serde(default)]
    token_hint: Option<String>,
    #[serde(default = "default_mode")]
    pub mode: MirrorMode,
    #[serde(default = "default_license")]
    pub license: License,
    #[serde(default = "yes")]
    pub auto_sync: bool,
    #[serde(default = "yes")]
    pub discussions: bool,
}

fn default_mode() -> MirrorMode {
    MirrorMode::ArticlesAndCode
}

fn default_license() -> License {
    License::Mit
}

fn yes() -> bool {
    true
}

impl Default for PublishSettings {
    fn default() -> Self {
        Self {
            repo: String::new(),
            token_sealed: None,
            token_hint: None,
            mode: default_mode(),
            license: default_license(),
            auto_sync: true,
            discussions: true,
        }
    }
}

/// What Settings shows: everything but the token.
#[derive(Debug, Serialize)]
pub struct PublishSettingsView {
    pub repo: String,
    pub token_hint: Option<String>,
    pub mode: MirrorMode,
    pub license: License,
    pub auto_sync: bool,
    pub discussions: bool,
}

impl From<&PublishSettings> for PublishSettingsView {
    fn from(settings: &PublishSettings) -> Self {
        Self {
            repo: settings.repo.clone(),
            token_hint: settings.token_hint.clone(),
            mode: settings.mode,
            license: settings.license,
            auto_sync: settings.auto_sync,
            discussions: settings.discussions,
        }
    }
}

/// The owner's edit: a missing `token` keeps the stored one, an empty one removes it.
#[derive(Debug, Deserialize)]
pub struct PublishSettingsUpdate {
    pub repo: String,
    #[serde(default)]
    pub token: Option<String>,
    pub mode: MirrorMode,
    pub license: License,
    pub auto_sync: bool,
    pub discussions: bool,
}

impl PublishSettings {
    pub fn configured(&self) -> bool {
        !self.repo.is_empty() && self.token_sealed.is_some()
    }

    fn token(&self) -> Result<String, AppError> {
        let sealed = self
            .token_sealed
            .as_deref()
            .ok_or_else(|| AppError::Validation("add a GitHub token first".into()))?;
        secret_box::open(sealed)
    }

    fn owner_and_name(&self) -> Result<(&str, &str), AppError> {
        self.repo
            .split_once('/')
            .ok_or_else(|| AppError::Validation("repository must be owner/name".into()))
    }

    pub fn apply(&self, update: PublishSettingsUpdate) -> Result<Self, AppError> {
        let repo = update.repo.trim().to_owned();
        let valid = repo.is_empty()
            || repo.split_once('/').is_some_and(|(owner, name)| {
                [owner, name].iter().all(|part| {
                    !part.is_empty()
                        && part
                            .chars()
                            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
                })
            });
        if !valid {
            return Err(AppError::Validation(
                "repository must look like owner/name".into(),
            ));
        }
        let (token_sealed, token_hint) = match update.token.as_deref().map(str::trim) {
            None => (self.token_sealed.clone(), self.token_hint.clone()),
            Some("") => (None, None),
            Some(token) => (
                Some(secret_box::seal(token)?),
                Some(secret_box::hint(token)),
            ),
        };
        Ok(Self {
            repo,
            token_sealed,
            token_hint,
            mode: update.mode,
            license: update.license,
            auto_sync: update.auto_sync,
            discussions: update.discussions,
        })
    }
}

pub async fn load_settings(pool: &PgPool) -> Result<PublishSettings, AppError> {
    let stored = PgSiteSettingsRepository::new(pool.clone())
        .get(SETTINGS_KEY)
        .await?;
    Ok(stored
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

pub async fn save_settings(pool: &PgPool, settings: &PublishSettings) -> Result<(), AppError> {
    let value = serde_json::to_value(settings)
        .map_err(|err| AppError::Config(format!("encode publish settings: {err}")))?;
    PgSiteSettingsRepository::new(pool.clone())
        .put(SETTINGS_KEY, &value)
        .await
}

/// What a repository check found.
#[derive(Debug, Serialize)]
pub struct RepoCheck {
    pub default_branch: String,
}

#[derive(Deserialize)]
struct RepoInfo {
    default_branch: String,
    private: bool,
}

/// Confirms the repository exists, is public and the token can read it.
pub async fn check_repository(settings: &PublishSettings) -> Result<RepoCheck, AppError> {
    let (owner, name) = settings.owner_and_name()?;
    let response = http_client()?
        .get(format!("https://api.github.com/repos/{owner}/{name}"))
        .bearer_auth(settings.token()?)
        .header("accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(unreachable)?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Err(AppError::Validation(format!(
            "{} was not found, or the token cannot see it",
            settings.repo
        )));
    }
    let info: RepoInfo = response
        .error_for_status()
        .map_err(|_| AppError::Validation("GitHub refused the token".into()))?
        .json()
        .await
        .map_err(unreachable)?;
    if info.private {
        return Err(AppError::Validation(
            "the repository is private; this mirror is meant to be public".into(),
        ));
    }
    Ok(RepoCheck {
        default_branch: info.default_branch,
    })
}

fn http_client() -> Result<reqwest::Client, AppError> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(format!(
            "genuine.dev publish (+{})",
            crate::config::site_url()
        ))
        .build()
        .map_err(|err| AppError::Config(format!("publish http client: {err}")))
}

fn unreachable(err: reqwest::Error) -> AppError {
    tracing::warn!("github publish: {err}");
    AppError::Validation("GitHub could not be reached; try again".to_owned())
}

struct GithubRemote {
    client: GithubRepoClient,
    branch: String,
}

impl MirrorRemote for GithubRemote {
    async fn head_tree(&self) -> Result<BTreeMap<String, String>, AppError> {
        self.client.files_under(&self.branch, "").await
    }

    async fn commit(&self, message: &str, changes: Vec<FileChange>) -> Result<CommitRef, AppError> {
        let changes: Vec<_> = changes
            .into_iter()
            .map(|change| github_repo::FileChange {
                path: change.path,
                content: change.content,
            })
            .collect();
        let committed = self
            .client
            .commit_changes(&self.branch, message, &changes)
            .await?
            .ok_or_else(|| AppError::Validation("GitHub accepted no commit".into()))?;
        Ok(CommitRef {
            sha: committed.sha,
            url: committed.url,
        })
    }
}

/// One row of sync history.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct SyncRun {
    pub id: Uuid,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    pub trigger: String,
    pub ok: bool,
    pub error: Option<String>,
    pub commit_sha: Option<String>,
    pub commit_url: Option<String>,
    pub files_changed: i32,
}

pub async fn recent_runs(pool: &PgPool, limit: i64) -> Result<Vec<SyncRun>, AppError> {
    Ok(sqlx::query_as(
        "select id, started_at, trigger, ok, error, commit_sha, commit_url, files_changed \
         from github_publish_runs order by started_at desc limit $1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

/// Shared handle: the API asks it to sync, the worker runs it, and a lock keeps the two apart.
#[derive(Clone)]
pub struct GithubPublisher {
    pool: PgPool,
    content_repo: SharedContentRepo,
    changed: Arc<Notify>,
    running: Arc<Mutex<()>>,
}

impl GithubPublisher {
    pub fn new(pool: PgPool, content_repo: SharedContentRepo) -> Self {
        let changed = content_repo.change_signal();
        Self {
            pool,
            content_repo,
            changed,
            running: Arc::new(Mutex::new(())),
        }
    }

    /// Starts the background loop: sync after content changes (debounced) and every so often.
    pub fn spawn_worker(&self) {
        let publisher = self.clone();
        tokio::spawn(async move {
            loop {
                let timed_out = tokio::time::timeout(RESYNC_EVERY, publisher.changed.notified())
                    .await
                    .is_err();
                tokio::time::sleep(DEBOUNCE).await;
                let settings = match load_settings(&publisher.pool).await {
                    Ok(settings) => settings,
                    Err(err) => {
                        tracing::warn!("github publish settings: {err}");
                        continue;
                    }
                };
                if !settings.configured() || !settings.auto_sync {
                    continue;
                }
                let trigger = if timed_out {
                    "scheduled"
                } else {
                    "content change"
                };
                // `run` records a failure itself; the loop only needs to keep going.
                let _ = publisher.run(trigger).await;
            }
        });
    }

    /// The mirror among the background jobs. `None` until a repository and token are saved.
    pub async fn as_job(&self) -> Result<Option<JobRow>, AppError> {
        let settings = load_settings(&self.pool).await?;
        if !settings.configured() {
            return Ok(None);
        }
        let last: Option<OwnRun> = sqlx::query_as(
            "select started_at, finished_at, error from github_publish_runs order by started_at desc limit 1",
        )
        .fetch_optional(&self.pool)
        .await?;
        let runs = if settings.auto_sync {
            "after each change"
        } else {
            "only by hand"
        };
        Ok(Some(JobRow {
            running: self.running.try_lock().is_err(),
            by_hand: true,
            ..JobRow::own(JOB_KEY, "Publish posts to GitHub", runs, last)
        }))
    }

    /// Asks the worker for a sync as if content had just changed.
    pub fn request_sync(&self) {
        self.changed.notify_one();
    }

    /// Syncs now and records the outcome in the history.
    pub async fn run(&self, trigger: &str) -> Result<SyncOutcome, AppError> {
        let _exclusive = self.running.lock().await;
        let started_at = OffsetDateTime::now_utc();
        let result = self.sync_once().await;
        self.record(started_at, trigger, &result).await;
        result
    }

    async fn sync_once(&self) -> Result<SyncOutcome, AppError> {
        let settings = load_settings(&self.pool).await?;
        let token = settings.token()?;
        let branch = check_repository(&settings).await?.default_branch;
        let posts = self.mirrored_posts().await?;
        if settings.discussions {
            self.ensure_discussions(&settings, &token, &posts).await;
        }
        let desired = self.desired_files(&settings, &posts).await?;
        let remote = GithubRemote {
            client: GithubRepoClient::new(&settings.repo, &token)?,
            branch,
        };
        github_mirror::sync(&remote, &desired).await
    }

    /// The posts the mirror carries: live, written by the owner, never drafts or seed.
    pub async fn mirrored_posts(&self) -> Result<Vec<Document>, AppError> {
        let owned: Vec<(String,)> = sqlx::query_as("select slug from documents where origin = $1")
            .bind(OWNER_ORIGIN)
            .fetch_all(&self.pool)
            .await?;
        let owned: std::collections::HashSet<String> =
            owned.into_iter().map(|(slug,)| slug).collect();
        let mut posts = self.content_repo.list_published_posts().await?;
        posts.retain(|post| owned.contains(&post.slug));
        Ok(posts)
    }

    pub async fn desired_files(
        &self,
        settings: &PublishSettings,
        posts: &[Document],
    ) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
        let links = discussion_links(&self.pool).await?;
        let holder = PgSiteSettingsRepository::new(self.pool.clone())
            .get(SiteProfile::SETTINGS_KEY)
            .await?
            .and_then(|value| serde_json::from_value::<SiteProfile>(value).ok())
            .unwrap_or_default()
            .brand;
        Ok(github_mirror::layout(&MirrorInput {
            posts,
            mode: settings.mode,
            license: settings.license,
            site_url: &crate::config::site_url(),
            repository: &settings.repo,
            holder: &holder,
            year: OffsetDateTime::now_utc().year(),
            discussions: &links,
        }))
    }

    /// Opens one Discussion per post that lacks one. A failure is logged and retried on the
    /// next sync; it must not stop the articles themselves from being published.
    async fn ensure_discussions(
        &self,
        settings: &PublishSettings,
        token: &str,
        posts: &[Document],
    ) {
        let existing = discussion_links(&self.pool).await.unwrap_or_default();
        for post in posts
            .iter()
            .filter(|post| !existing.contains_key(&post.slug))
        {
            let url = format!(
                "{}{}",
                crate::config::site_url().trim_end_matches('/'),
                crate::domain::post_path(&post.slug)
            );
            let body = format!("Discuss [{}]({url}).", post.title);
            match discussions::create(&settings.repo, token, &post.title, &body).await {
                Ok(link) => {
                    let saved = sqlx::query(
                        "insert into github_post_discussions (slug, discussion_url) values ($1, $2) \
                         on conflict (slug) do nothing",
                    )
                    .bind(&post.slug)
                    .bind(&link)
                    .execute(&self.pool)
                    .await;
                    if let Err(err) = saved {
                        tracing::warn!(slug = %post.slug, "record discussion link: {err}");
                    }
                }
                Err(err) => tracing::warn!(slug = %post.slug, "create discussion: {err}"),
            }
        }
    }

    async fn record(
        &self,
        started_at: OffsetDateTime,
        trigger: &str,
        result: &Result<SyncOutcome, AppError>,
    ) {
        let (ok, error, commit, changed) = match result {
            Ok(SyncOutcome::Unchanged) => (true, None, None, 0),
            Ok(SyncOutcome::Committed {
                commit,
                files_changed,
            }) => (true, None, Some(commit.clone()), *files_changed),
            Err(err) => (false, Some(err.reason()), None, 0),
        };
        // An unchanged sync is the common case on the periodic tick; recording it would bury real commits.
        if ok && commit.is_none() && trigger == "scheduled" {
            return;
        }
        let inserted = sqlx::query(
            "insert into github_publish_runs \
             (id, started_at, finished_at, trigger, ok, error, commit_sha, commit_url, files_changed) \
             values ($1, $2, now(), $3, $4, $5, $6, $7, $8)",
        )
        .bind(Uuid::now_v7())
        .bind(started_at)
        .bind(trigger)
        .bind(ok)
        .bind(error)
        .bind(commit.as_ref().map(|c| c.sha.clone()))
        .bind(commit.as_ref().map(|c| c.url.clone()))
        .bind(i32::try_from(changed).unwrap_or(i32::MAX))
        .execute(&self.pool)
        .await;
        if let Err(err) = inserted {
            tracing::warn!("record github publish run: {err}");
        }
    }
}

pub async fn discussion_links(pool: &PgPool) -> Result<DiscussionLinks, AppError> {
    let rows: Vec<(String, String)> =
        sqlx::query_as("select slug, discussion_url from github_post_discussions")
            .fetch_all(pool)
            .await?;
    Ok(rows.into_iter().collect())
}

/// One line of the file-tree preview.
#[derive(Debug, Serialize)]
pub struct PreviewEntry {
    pub path: String,
    /// `new`, `edited`, `removed` or `same`.
    pub state: &'static str,
}

/// What the repository would contain, and which files the next sync would touch.
pub async fn preview(publisher: &GithubPublisher) -> Result<Vec<PreviewEntry>, AppError> {
    let settings = load_settings(&publisher.pool).await?;
    let posts = publisher.mirrored_posts().await?;
    let desired = publisher.desired_files(&settings, &posts).await?;
    let existing = if settings.configured() {
        let branch = check_repository(&settings).await?.default_branch;
        GithubRepoClient::new(&settings.repo, &settings.token()?)?
            .files_under(&branch, "")
            .await?
    } else {
        BTreeMap::new()
    };
    let mut entries: BTreeMap<String, &'static str> = desired
        .iter()
        .map(|(path, content)| {
            let state = match existing.get(path) {
                None => "new",
                Some(sha) if *sha == github_mirror::git_blob_sha(content) => "same",
                Some(_) => "edited",
            };
            (path.clone(), state)
        })
        .collect();
    for change in github_mirror::plan_changes(&desired, &existing) {
        if change.content.is_none() {
            entries.insert(change.path, "removed");
        }
    }
    Ok(entries
        .into_iter()
        .map(|(path, state)| PreviewEntry { path, state })
        .collect())
}

/// The links a post page shows, when the mirror is on and carries the post.
#[derive(Debug, Serialize)]
pub struct PostLinks {
    pub article_url: Option<String>,
    pub code_url: Option<String>,
    pub discussion_url: Option<String>,
}

pub async fn post_links(pool: &PgPool, post: &Document) -> Result<Option<PostLinks>, AppError> {
    let settings = load_settings(pool).await?;
    if !settings.configured() {
        return Ok(None);
    }
    let owned: Option<(String,)> =
        sqlx::query_as("select slug from documents where slug = $1 and origin = $2")
            .bind(&post.slug)
            .bind(OWNER_ORIGIN)
            .fetch_optional(pool)
            .await?;
    if owned.is_none() {
        return Ok(None);
    }
    let base = format!("https://github.com/{}/", settings.repo);
    let has_article = settings.mode != MirrorMode::CodeOnly;
    let has_code = settings.mode != MirrorMode::ArticlesOnly && github_mirror::has_code_files(post);
    Ok(Some(PostLinks {
        article_url: has_article.then(|| format!("{base}blob/HEAD/posts/{}.md", post.slug)),
        code_url: has_code.then(|| format!("{base}tree/HEAD/code/{}", post.slug)),
        discussion_url: discussion_links(pool).await?.remove(&post.slug),
    }))
}
