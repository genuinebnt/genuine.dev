//! Recent GitHub Discussions of one repository, for the Library's side panel.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use crate::app::ports::SiteSettingsRepository;
use crate::error::AppError;
use crate::infra::secret_box;

const SHOWN: usize = 5;

const QUERY: &str = "query($owner: String!, $name: String!, $first: Int!) { \
    repository(owner: $owner, name: $name) { \
      discussions(first: $first, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { \
        title url updatedAt author { login } \
        comments(last: 1) { totalCount nodes { author { login } } } } } } }";

const TOKEN_KEY: &str = "discussions_token";

/// The GitHub token that reads the Discussions, typed in Settings → Site. GitHub serves
/// Discussions only through its GraphQL API, which answers no anonymous request.
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct StoredToken {
    sealed: Option<String>,
    /// The last four characters; a client never sees more.
    pub hint: Option<String>,
}

impl StoredToken {
    pub fn seal(token: &str) -> Result<Self, AppError> {
        let token = token.trim();
        if token.is_empty() {
            return Err(AppError::Validation("paste a token to save".into()));
        }
        Ok(Self {
            sealed: Some(secret_box::seal(token)?),
            hint: Some(secret_box::hint(token)),
        })
    }

    /// The token itself, for calling GitHub. `None` until the owner has saved one.
    pub fn open(&self) -> Result<Option<String>, AppError> {
        self.sealed.as_deref().map(secret_box::open).transpose()
    }
}

pub async fn load_token(settings: &impl SiteSettingsRepository) -> Result<StoredToken, AppError> {
    Ok(settings
        .get(TOKEN_KEY)
        .await?
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

pub async fn save_token(
    settings: &impl SiteSettingsRepository,
    token: &StoredToken,
) -> Result<(), AppError> {
    let value = serde_json::to_value(token)
        .map_err(|err| AppError::Config(format!("encode discussions token: {err}")))?;
    settings.put(TOKEN_KEY, &value).await
}

/// One discussion as the panel lists it.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct Discussion {
    pub title: String,
    pub url: String,
    pub comments: u32,
    /// The last word was someone else's, so the owner has yet to answer.
    pub awaiting_reply: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
}

#[derive(Deserialize)]
struct Response {
    data: Option<Data>,
}

#[derive(Deserialize)]
struct Data {
    repository: Option<Repository>,
}

#[derive(Deserialize)]
struct Repository {
    discussions: Nodes<Node>,
}

#[derive(Deserialize)]
struct Nodes<T> {
    nodes: Vec<T>,
}

#[derive(Deserialize)]
struct Author {
    login: String,
}

#[derive(Deserialize)]
struct Comments {
    #[serde(rename = "totalCount")]
    total_count: u32,
    nodes: Vec<CommentNode>,
}

#[derive(Deserialize)]
struct CommentNode {
    author: Option<Author>,
}

#[derive(Deserialize)]
struct Node {
    title: String,
    url: String,
    #[serde(rename = "updatedAt", with = "time::serde::rfc3339")]
    updated_at: OffsetDateTime,
    author: Option<Author>,
    comments: Comments,
}

/// The repository's most recently active discussions, newest first.
pub async fn recent(repo: &str, token: &str) -> Result<Vec<Discussion>, AppError> {
    let (owner, name) = repo
        .split_once('/')
        .ok_or_else(|| AppError::Validation("discussions repository must be owner/name".into()))?;
    let unreachable = |err: reqwest::Error| {
        tracing::warn!("github discussions {repo}: {err}");
        AppError::Validation("GitHub could not be reached; try again".to_owned())
    };
    let response = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent(format!(
            "genuine.dev library (+{})",
            crate::config::site_url()
        ))
        .build()
        .map_err(|err| AppError::Config(format!("discussions http client: {err}")))?
        .post("https://api.github.com/graphql")
        .bearer_auth(token)
        .json(&serde_json::json!({
            "query": QUERY,
            "variables": { "owner": owner, "name": name, "first": SHOWN },
        }))
        .send()
        .await
        .map_err(unreachable)?
        .error_for_status()
        .map_err(|err| {
            tracing::warn!("github discussions {repo}: {err}");
            AppError::Validation(
                "GitHub refused the token; replace it in Settings → Site".to_owned(),
            )
        })?
        .json::<Response>()
        .await
        .map_err(unreachable)?;
    let repository = response
        .data
        .and_then(|data| data.repository)
        .ok_or_else(|| {
            AppError::Validation(format!("{repo} has no Discussions this token can read"))
        })?;
    Ok(repository
        .discussions
        .nodes
        .into_iter()
        .map(|node| into_discussion(node, owner))
        .collect())
}

const REPOSITORY_QUERY: &str = "query($owner: String!, $name: String!) { \
    repository(owner: $owner, name: $name) { id discussionCategories(first: 25) { nodes { id name } } } }";

const CREATE_MUTATION: &str = "mutation($repositoryId: ID!, $categoryId: ID!, $title: String!, $body: String!) { \
    createDiscussion(input: {repositoryId: $repositoryId, categoryId: $categoryId, title: $title, body: $body}) { \
      discussion { url } } }";

/// The category new discussions are filed under when the repository has it.
const PREFERRED_CATEGORY: &str = "General";

/// Opens a discussion in `repo` and returns its address. Callers record the address so the
/// same post never gets a second thread.
pub async fn create(repo: &str, token: &str, title: &str, body: &str) -> Result<String, AppError> {
    let (owner, name) = repo
        .split_once('/')
        .ok_or_else(|| AppError::Validation("discussions repository must be owner/name".into()))?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(format!(
            "genuine.dev publish (+{})",
            crate::config::site_url()
        ))
        .build()
        .map_err(|err| AppError::Config(format!("discussions http client: {err}")))?;
    let repository = graphql(
        &client,
        token,
        REPOSITORY_QUERY,
        serde_json::json!({ "owner": owner, "name": name }),
    )
    .await?;
    let repository = &repository["repository"];
    let categories = repository["discussionCategories"]["nodes"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let category = categories
        .iter()
        .find(|node| node["name"] == PREFERRED_CATEGORY)
        .or_else(|| categories.first())
        .and_then(|node| node["id"].as_str())
        .ok_or_else(|| AppError::Validation(format!("turn on Discussions in {repo} first")))?;
    let repository_id = repository["id"]
        .as_str()
        .ok_or_else(|| AppError::Validation(format!("{repo} was not found")))?;
    let created = graphql(
        &client,
        token,
        CREATE_MUTATION,
        serde_json::json!({
            "repositoryId": repository_id, "categoryId": category, "title": title, "body": body,
        }),
    )
    .await?;
    created["createDiscussion"]["discussion"]["url"]
        .as_str()
        .map(str::to_owned)
        .ok_or_else(|| AppError::Validation("GitHub did not return the new discussion".into()))
}

async fn graphql(
    client: &reqwest::Client,
    token: &str,
    query: &str,
    variables: serde_json::Value,
) -> Result<serde_json::Value, AppError> {
    let unreachable = |err: reqwest::Error| {
        tracing::warn!("github graphql: {err}");
        AppError::Validation("GitHub could not be reached; try again".to_owned())
    };
    let response: serde_json::Value = client
        .post("https://api.github.com/graphql")
        .bearer_auth(token)
        .json(&serde_json::json!({ "query": query, "variables": variables }))
        .send()
        .await
        .map_err(unreachable)?
        .error_for_status()
        .map_err(|err| {
            tracing::warn!("github graphql: {err}");
            AppError::Validation("GitHub refused the token; give it Discussions access".to_owned())
        })?
        .json()
        .await
        .map_err(unreachable)?;
    if let Some(message) = response["errors"][0]["message"].as_str() {
        return Err(AppError::Validation(format!("GitHub: {message}")));
    }
    Ok(response["data"].clone())
}

fn into_discussion(node: Node, owner: &str) -> Discussion {
    let last_word = node
        .comments
        .nodes
        .last()
        .and_then(|comment| comment.author.as_ref())
        .or(node.author.as_ref());
    Discussion {
        awaiting_reply: last_word.is_some_and(|author| !author.login.eq_ignore_ascii_case(owner)),
        title: node.title,
        url: node.url,
        comments: node.comments.total_count,
        updated_at: node.updated_at,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn node(author: &str, last_commenter: Option<&str>) -> Node {
        serde_json::from_value(serde_json::json!({
            "title": "Lock-free queue",
            "url": "https://github.com/o/r/discussions/1",
            "updatedAt": "2026-11-01T10:00:00Z",
            "author": { "login": author },
            "comments": {
                "totalCount": last_commenter.map_or(0, |_| 3),
                "nodes": last_commenter.map(|login| serde_json::json!({ "author": { "login": login } })).into_iter().collect::<Vec<_>>(),
            },
        }))
        .expect("valid discussion node")
    }

    #[test]
    fn awaits_a_reply_when_a_reader_spoke_last() {
        assert!(into_discussion(node("reader", Some("reader")), "owner").awaiting_reply);
    }

    #[test]
    fn does_not_await_when_the_owner_spoke_last_whatever_the_letter_case() {
        assert!(!into_discussion(node("reader", Some("Owner")), "owner").awaiting_reply);
    }

    #[test]
    fn a_discussion_without_comments_awaits_unless_the_owner_opened_it() {
        assert!(into_discussion(node("reader", None), "owner").awaiting_reply);
        assert!(!into_discussion(node("owner", None), "owner").awaiting_reply);
    }
}
