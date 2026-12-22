//! A small client for committing many files to one GitHub repository at once,
//! through the Git Data API. One call is one commit, however many files change,
//! and a call that changes nothing makes no commit.
//!
//! The token belongs to the owner and is never logged; errors name the step and
//! GitHub's status, not the request.

use std::collections::BTreeMap;
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde::Deserialize;
use serde_json::{Value, json};
use sha1::{Digest, Sha1};

use crate::error::AppError;

const API_BASE: &str = "https://api.github.com";

/// One file to add, replace or (with `None`) remove.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileChange {
    pub path: String,
    pub content: Option<Vec<u8>>,
}

/// The commit a sync created.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommittedSync {
    pub sha: String,
    pub url: String,
    pub files_changed: usize,
}

/// What a token may do in a repository, as GitHub reports it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RepositoryAccess {
    pub default_branch: String,
    pub private: bool,
    pub can_push: bool,
}

pub struct GithubRepoClient {
    owner: String,
    repo: String,
    token: String,
    api_base: String,
    http: reqwest::Client,
}

impl GithubRepoClient {
    /// `owner_and_repo` is `owner/name`.
    pub fn new(owner_and_repo: &str, token: &str) -> Result<Self, AppError> {
        Self::with_api_base(owner_and_repo, token, API_BASE)
    }

    pub fn with_api_base(
        owner_and_repo: &str,
        token: &str,
        api_base: &str,
    ) -> Result<Self, AppError> {
        let (owner, repo) = parse_owner_and_repo(owner_and_repo)?;
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .user_agent(format!("genuine.dev (+{})", crate::config::site_url()))
            .build()
            .map_err(|err| AppError::Config(format!("github http client: {err}")))?;
        Ok(Self {
            owner,
            repo,
            token: token.to_owned(),
            api_base: api_base.trim_end_matches('/').to_owned(),
            http,
        })
    }

    /// What the token can see and do in the repository.
    pub async fn inspect(&self) -> Result<RepositoryAccess, AppError> {
        let repository: Value = self.get("", "read the repository").await?;
        Ok(RepositoryAccess {
            default_branch: repository["default_branch"]
                .as_str()
                .unwrap_or("main")
                .to_owned(),
            private: repository["private"].as_bool().unwrap_or(false),
            can_push: repository["permissions"]["push"].as_bool().unwrap_or(false),
        })
    }

    /// The content of every file under `prefix` on `branch`.
    pub async fn read_files_under(
        &self,
        branch: &str,
        prefix: &str,
    ) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
        let mut files = BTreeMap::new();
        for (path, blob_sha) in self.files_under(branch, prefix).await? {
            files.insert(path, self.read_blob(&blob_sha).await?);
        }
        Ok(files)
    }

    /// One file's content by the git blob sha [`Self::files_under`] gave for it.
    pub async fn read_blob(&self, blob_sha: &str) -> Result<Vec<u8>, AppError> {
        let response = self
            .authorized(
                self.http
                    .get(self.url(&format!("/git/blobs/{blob_sha}")))
                    .header("Accept", "application/vnd.github.raw+json"),
            )
            .send()
            .await
            .map_err(unreachable)?;
        if !response.status().is_success() {
            return Err(refused(response.status().as_u16(), "read a file"));
        }
        Ok(response.bytes().await.map_err(unreachable)?.to_vec())
    }

    /// Every file under `prefix` on `branch` as path → git blob sha. Empty
    /// for an empty repository.
    pub async fn files_under(
        &self,
        branch: &str,
        prefix: &str,
    ) -> Result<BTreeMap<String, String>, AppError> {
        let Some(commit_sha) = self.branch_head(branch).await? else {
            return Ok(BTreeMap::new());
        };
        let commit: Value = self
            .get(&format!("/git/commits/{commit_sha}"), "read the commit")
            .await?;
        let tree_sha = commit["tree"]["sha"].as_str().unwrap_or_default();
        let tree: TreeResponse = self
            .get(
                &format!("/git/trees/{tree_sha}?recursive=1"),
                "read the file tree",
            )
            .await?;
        if tree.truncated {
            return Err(AppError::Validation(
                "the backup repository tree is too large for GitHub to list in one call".to_owned(),
            ));
        }
        Ok(tree
            .tree
            .into_iter()
            .filter(|entry| entry.kind == "blob" && entry.path.starts_with(prefix))
            .map(|entry| (entry.path, entry.sha))
            .collect())
    }

    /// Makes the files under `prefix` equal `desired` in a single commit on
    /// `branch`. Files elsewhere in the repository (a README, a licence) are
    /// untouched. Returns `None` when nothing differs.
    pub async fn sync_directory(
        &self,
        branch: &str,
        prefix: &str,
        desired: &BTreeMap<String, Vec<u8>>,
        message: &str,
    ) -> Result<Option<CommittedSync>, AppError> {
        let head = self.ensure_branch(branch).await?;
        let existing = self.files_under(branch, prefix).await?;
        let changes = plan_changes(&existing, desired);
        if changes.is_empty() {
            return Ok(None);
        }
        self.commit(branch, &head, message, &changes)
            .await
            .map(Some)
    }

    /// Applies `changes` in a single commit on `branch`; `None` content deletes
    /// the file. The commit's author is the token's user.
    pub async fn commit_changes(
        &self,
        branch: &str,
        message: &str,
        changes: &[FileChange],
    ) -> Result<Option<CommittedSync>, AppError> {
        if changes.is_empty() {
            return Ok(None);
        }
        let head = self.ensure_branch(branch).await?;
        self.commit(branch, &head, message, changes).await.map(Some)
    }

    /// The branch's head commit, creating the first commit of an empty
    /// repository with a README so the Git Data API has something to build on.
    async fn ensure_branch(&self, branch: &str) -> Result<String, AppError> {
        if let Some(head) = self.branch_head(branch).await? {
            return Ok(head);
        }
        let created: Value = self
            .send(
                self.http
                    .put(self.url("/contents/README.md"))
                    .json(&json!({
                        "message": "Initialise content backup",
                        "content": STANDARD.encode(
                            "# Content backup\n\nWritten by genuine.dev. Edit content in the site, not here.\n"
                        ),
                        "branch": branch,
                    })),
                "create the first commit",
            )
            .await?;
        created["commit"]["sha"]
            .as_str()
            .map(str::to_owned)
            .ok_or_else(|| AppError::Validation("GitHub did not return the first commit".into()))
    }

    async fn branch_head(&self, branch: &str) -> Result<Option<String>, AppError> {
        let response = self
            .authorized(self.http.get(self.url(&format!("/git/ref/heads/{branch}"))))
            .send()
            .await
            .map_err(unreachable)?;
        // 404 is a missing branch and 409 an empty repository: both mean "no head yet".
        if matches!(response.status().as_u16(), 404 | 409) {
            return Ok(None);
        }
        let reference: Value = Self::read(response, "read the branch").await?;
        Ok(reference["object"]["sha"].as_str().map(str::to_owned))
    }

    async fn commit(
        &self,
        branch: &str,
        parent_commit: &str,
        message: &str,
        changes: &[FileChange],
    ) -> Result<CommittedSync, AppError> {
        let parent: Value = self
            .get(&format!("/git/commits/{parent_commit}"), "read the commit")
            .await?;
        let base_tree = parent["tree"]["sha"].as_str().unwrap_or_default();
        let mut entries = Vec::with_capacity(changes.len());
        for change in changes {
            let blob_sha = match &change.content {
                Some(bytes) => Value::String(self.create_blob(bytes).await?),
                None => Value::Null,
            };
            entries.push(json!({
                "path": change.path, "mode": "100644", "type": "blob", "sha": blob_sha,
            }));
        }
        let tree: Value = self
            .post(
                "/git/trees",
                &json!({ "base_tree": base_tree, "tree": entries }),
                "write the file tree",
            )
            .await?;
        let commit: Value = self
            .post(
                "/git/commits",
                &json!({ "message": message, "tree": tree["sha"], "parents": [parent_commit] }),
                "write the commit",
            )
            .await?;
        let sha = commit["sha"].as_str().unwrap_or_default().to_owned();
        let _: Value = self
            .send(
                self.http
                    .patch(self.url(&format!("/git/refs/heads/{branch}")))
                    .json(&json!({ "sha": sha })),
                "move the branch",
            )
            .await?;
        Ok(CommittedSync {
            url: format!(
                "https://github.com/{}/{}/commit/{sha}",
                self.owner, self.repo
            ),
            sha,
            files_changed: changes.len(),
        })
    }

    async fn create_blob(&self, bytes: &[u8]) -> Result<String, AppError> {
        let blob: Value = self
            .post(
                "/git/blobs",
                &json!({ "content": STANDARD.encode(bytes), "encoding": "base64" }),
                "upload a file",
            )
            .await?;
        Ok(blob["sha"].as_str().unwrap_or_default().to_owned())
    }

    /// Reads the file at `path` on `branch`, or `None` when it does not exist.
    pub async fn read_file(&self, branch: &str, path: &str) -> Result<Option<Vec<u8>>, AppError> {
        let response = self
            .authorized(
                self.http
                    .get(self.url(&format!("/contents/{path}?ref={branch}")))
                    .header("Accept", "application/vnd.github.raw+json"),
            )
            .send()
            .await
            .map_err(unreachable)?;
        if response.status().as_u16() == 404 {
            return Ok(None);
        }
        if !response.status().is_success() {
            return Err(refused(response.status().as_u16(), "read a file"));
        }
        Ok(Some(response.bytes().await.map_err(unreachable)?.to_vec()))
    }

    fn url(&self, path: &str) -> String {
        format!("{}/repos/{}/{}{path}", self.api_base, self.owner, self.repo)
    }

    fn authorized(&self, request: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        request
            .bearer_auth(&self.token)
            .header("X-GitHub-Api-Version", "2022-11-28")
    }

    async fn get<T: for<'de> Deserialize<'de>>(
        &self,
        path: &str,
        doing: &str,
    ) -> Result<T, AppError> {
        self.send(self.http.get(self.url(path)), doing).await
    }

    async fn post<T: for<'de> Deserialize<'de>>(
        &self,
        path: &str,
        body: &Value,
        doing: &str,
    ) -> Result<T, AppError> {
        self.send(self.http.post(self.url(path)).json(body), doing)
            .await
    }

    async fn send<T: for<'de> Deserialize<'de>>(
        &self,
        request: reqwest::RequestBuilder,
        doing: &str,
    ) -> Result<T, AppError> {
        let response = self.authorized(request).send().await.map_err(unreachable)?;
        Self::read(response, doing).await
    }

    async fn read<T: for<'de> Deserialize<'de>>(
        response: reqwest::Response,
        doing: &str,
    ) -> Result<T, AppError> {
        if !response.status().is_success() {
            return Err(refused(response.status().as_u16(), doing));
        }
        response.json::<T>().await.map_err(unreachable)
    }
}

#[derive(Deserialize)]
struct TreeResponse {
    tree: Vec<TreeEntry>,
    #[serde(default)]
    truncated: bool,
}

#[derive(Deserialize)]
struct TreeEntry {
    path: String,
    sha: String,
    #[serde(rename = "type")]
    kind: String,
}

fn unreachable(err: reqwest::Error) -> AppError {
    tracing::warn!("github unreachable: {}", err.without_url());
    AppError::Validation("GitHub could not be reached; try again".to_owned())
}

fn refused(status: u16, doing: &str) -> AppError {
    let hint = match status {
        401 => "the token is invalid or expired",
        403 => "the token may not write to this repository (it needs Contents: read and write)",
        404 => "the repository was not found, or the token cannot see it",
        422 => "GitHub rejected the change",
        _ => "unexpected response",
    };
    AppError::Validation(format!("GitHub refused to {doing} ({status}): {hint}"))
}

/// `owner/name` into its two parts, rejecting anything that is not a plain repository name.
pub fn parse_owner_and_repo(value: &str) -> Result<(String, String), AppError> {
    let valid_part = |part: &str| {
        !part.is_empty()
            && part
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    };
    match value.trim().split_once('/') {
        Some((owner, repo)) if valid_part(owner) && valid_part(repo) => {
            Ok((owner.to_owned(), repo.to_owned()))
        }
        _ => Err(AppError::Validation(
            "repository must look like owner/name".to_owned(),
        )),
    }
}

/// The sha Git gives a file's content, so unchanged files are recognised
/// without being uploaded.
pub fn git_blob_sha(content: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(format!("blob {}\0", content.len()));
    hasher.update(content);
    hasher
        .finalize()
        .iter()
        .fold(String::new(), |mut hex, byte| {
            hex.push_str(&format!("{byte:02x}"));
            hex
        })
}

/// What must change for `existing` (path → blob sha) to become `desired`.
fn plan_changes(
    existing: &BTreeMap<String, String>,
    desired: &BTreeMap<String, Vec<u8>>,
) -> Vec<FileChange> {
    let additions_and_edits = desired
        .iter()
        .filter(|(path, content)| existing.get(*path) != Some(&git_blob_sha(content)))
        .map(|(path, content)| FileChange {
            path: path.clone(),
            content: Some(content.clone()),
        });
    let removals = existing
        .keys()
        .filter(|path| !desired.contains_key(*path))
        .map(|path| FileChange {
            path: path.clone(),
            content: None,
        });
    additions_and_edits.chain(removals).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blob_sha_matches_what_git_computes() {
        // `printf 'hello\n' | git hash-object --stdin`
        assert_eq!(
            git_blob_sha(b"hello\n"),
            "ce013625030ba8dba906f756967f9e9ca394464a"
        );
    }

    #[test]
    fn plans_nothing_when_every_file_is_already_current() {
        let desired = BTreeMap::from([("content/a.md".to_owned(), b"hello\n".to_vec())]);
        let existing = BTreeMap::from([(
            "content/a.md".to_owned(),
            "ce013625030ba8dba906f756967f9e9ca394464a".to_owned(),
        )]);
        assert!(plan_changes(&existing, &desired).is_empty());
    }

    #[test]
    fn plans_edits_additions_and_removals() {
        let desired = BTreeMap::from([
            ("content/a.md".to_owned(), b"new".to_vec()),
            ("content/b.md".to_owned(), b"added".to_vec()),
        ]);
        let existing = BTreeMap::from([
            ("content/a.md".to_owned(), "stale".to_owned()),
            ("content/gone.md".to_owned(), "stale".to_owned()),
        ]);
        let changes = plan_changes(&existing, &desired);
        assert_eq!(changes.len(), 3);
        assert!(
            changes
                .iter()
                .any(|c| c.path == "content/gone.md" && c.content.is_none())
        );
    }

    #[test]
    fn rejects_a_repository_that_is_not_owner_slash_name() {
        assert!(parse_owner_and_repo("genuinebnt/blog-backup").is_ok());
        assert!(parse_owner_and_repo("no-slash").is_err());
        assert!(parse_owner_and_repo("a/b/c").is_err());
        assert!(parse_owner_and_repo("https://github.com/a/b").is_err());
    }
}
