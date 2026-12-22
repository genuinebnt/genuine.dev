//! GitHub Discussions as the home of a post's comments. GitHub serves Discussions only through
//! its GraphQL API, which answers no anonymous request, so reading uses the App's own token and
//! writing uses the reader's.

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use time::OffsetDateTime;

use crate::app::ports::{DiscussionError, DiscussionHost, ThreadRef};
use crate::domain::{CommentBody, Person, Reaction, ReactionKind, RepoName, Thread, ThreadComment};
use crate::infra::github_app::{AppCredentials, Github};

/// The category a post's thread is filed under, then the one GitHub makes by default. Both
/// should use the Announcement format, so only the owner and the site can start threads.
const CATEGORIES: [&str; 2] = ["Comments", "Announcements"];

const THREAD_QUERY: &str = "query($id: ID!) { node(id: $id) { ... on Discussion { id url locked \
    comments(first: 50) { totalCount nodes { ...Words upvoteCount replies(first: 50) { nodes { ...Words } } } } } } } \
    fragment Words on DiscussionComment { id body createdAt url isMinimized deletedAt viewerCanUpdate viewerCanDelete \
    author { login url } reactionGroups { content viewerHasReacted reactors { totalCount } } }";

const REPOSITORY_QUERY: &str = "query($owner: String!, $name: String!) { \
    repository(owner: $owner, name: $name) { id hasDiscussionsEnabled \
    discussionCategories(first: 25) { nodes { id name } } } }";

const OPEN_MUTATION: &str = "mutation($repository: ID!, $category: ID!, $title: String!, $body: String!) { \
    createDiscussion(input: {repositoryId: $repository, categoryId: $category, title: $title, body: $body}) { \
    discussion { id url } } }";

const ADD_MUTATION: &str = "mutation($thread: ID!, $body: String!, $replyTo: ID) { \
    addDiscussionComment(input: {discussionId: $thread, body: $body, replyToId: $replyTo}) { comment { id } } }";

const REPOSITORY_OF_QUERY: &str = "query($id: ID!) { node(id: $id) { ... on DiscussionComment { \
    discussion { repository { nameWithOwner } } } } }";

const EDIT_MUTATION: &str = "mutation($id: ID!, $body: String!) { \
    updateDiscussionComment(input: {commentId: $id, body: $body}) { comment { id } } }";

const DELETE_MUTATION: &str =
    "mutation($id: ID!) { deleteDiscussionComment(input: {id: $id}) { comment { id } } }";

const REACT_MUTATION: &str = "mutation($id: ID!, $content: ReactionContent!) { \
    addReaction(input: {subjectId: $id, content: $content}) { reaction { content } } }";

const UNREACT_MUTATION: &str = "mutation($id: ID!, $content: ReactionContent!) { \
    removeReaction(input: {subjectId: $id, content: $content}) { reaction { content } } }";

const RECENT_QUERY: &str = "query($owner: String!, $name: String!) { \
    repository(owner: $owner, name: $name) { \
      discussions(first: 5, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { \
        title url updatedAt author { login } \
        comments(last: 1) { totalCount nodes { author { login } } } } } } }";

/// The host behind one App.
pub struct GithubDiscussions<'a> {
    pub github: &'a Github,
    pub app: &'a AppCredentials,
}

/// One discussion as the Library's panel lists it.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct RecentDiscussion {
    pub title: String,
    pub url: String,
    pub comments: u32,
    /// The last word was someone else's, so the owner has yet to answer.
    pub awaiting_reply: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
}

impl GithubDiscussions<'_> {
    async fn as_site(
        &self,
        repo: &RepoName,
        query: &str,
        variables: Value,
    ) -> Result<Value, DiscussionError> {
        let token = self.github.installation_token(self.app, repo).await?;
        self.github
            .graphql(&token, query, variables)
            .await
            .map_err(|err| match err {
                DiscussionError::SignedOut => DiscussionError::Refused(
                    "GitHub refused the App: check it is still installed".to_owned(),
                ),
                other => other,
            })
    }

    /// The repository's id and the category new threads go in, or why it cannot hold comments.
    async fn repository(
        &self,
        repo: &RepoName,
    ) -> Result<(String, String, String), DiscussionError> {
        let data = self
            .as_site(
                repo,
                REPOSITORY_QUERY,
                json!({ "owner": repo.owner(), "name": repo.name() }),
            )
            .await?;
        let repository = &data["repository"];
        if repository["hasDiscussionsEnabled"] != true {
            return Err(DiscussionError::Refused(format!(
                "turn on Discussions in {repo} first"
            )));
        }
        let categories = repository["discussionCategories"]["nodes"]
            .as_array()
            .cloned()
            .unwrap_or_default();
        let category = CATEGORIES
            .iter()
            .find_map(|wanted| categories.iter().find(|node| node["name"] == *wanted));
        match (repository["id"].as_str(), category) {
            (Some(id), Some(category)) => Ok((
                id.to_owned(),
                category["id"].as_str().unwrap_or_default().to_owned(),
                category["name"].as_str().unwrap_or_default().to_owned(),
            )),
            _ => Err(DiscussionError::Refused(format!(
                "add a discussion category called Comments to {repo}"
            ))),
        }
    }

    /// Whether comments can work here; the answer names the category they will use.
    pub async fn check(&self, repo: &RepoName) -> Result<String, DiscussionError> {
        Ok(self.repository(repo).await?.2)
    }

    /// The repository's most recently active discussions, newest first.
    pub async fn recent(&self, repo: &RepoName) -> Result<Vec<RecentDiscussion>, DiscussionError> {
        let data = self
            .as_site(
                repo,
                RECENT_QUERY,
                json!({ "owner": repo.owner(), "name": repo.name() }),
            )
            .await?;
        Ok(data["repository"]["discussions"]["nodes"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|node| recent_discussion(node, repo.owner()))
            .collect())
    }
}

impl DiscussionHost for GithubDiscussions<'_> {
    async fn read_thread(
        &self,
        repo: &RepoName,
        thread_id: &str,
        reader: Option<&str>,
    ) -> Result<Option<Thread>, DiscussionError> {
        let variables = json!({ "id": thread_id });
        let answer = match reader {
            Some(token) => self.github.graphql(token, THREAD_QUERY, variables).await,
            None => self.as_site(repo, THREAD_QUERY, variables).await,
        };
        match answer {
            Ok(data) => Ok(thread_from(&data["node"], reader.is_some())),
            Err(DiscussionError::ThreadGone) => Ok(None),
            Err(err) => Err(err),
        }
    }

    async fn open_thread(
        &self,
        repo: &RepoName,
        title: &str,
        body: &str,
    ) -> Result<ThreadRef, DiscussionError> {
        let (repository, category, _) = self.repository(repo).await?;
        let data = self
            .as_site(
                repo,
                OPEN_MUTATION,
                json!({ "repository": repository, "category": category, "title": title, "body": body }),
            )
            .await?;
        let discussion = &data["createDiscussion"]["discussion"];
        match (discussion["id"].as_str(), discussion["url"].as_str()) {
            (Some(id), Some(url)) => Ok(ThreadRef {
                id: id.to_owned(),
                url: url.to_owned(),
            }),
            _ => Err(DiscussionError::Refused(
                "GitHub did not return the new discussion".to_owned(),
            )),
        }
    }

    async fn add_comment(
        &self,
        reader: &str,
        thread_id: &str,
        reply_to: Option<&str>,
        body: &CommentBody,
    ) -> Result<(), DiscussionError> {
        self.github
            .graphql(
                reader,
                ADD_MUTATION,
                json!({ "thread": thread_id, "body": body.as_str(), "replyTo": reply_to }),
            )
            .await?;
        Ok(())
    }

    async fn comment_repository(
        &self,
        reader: &str,
        comment_id: &str,
    ) -> Result<Option<String>, DiscussionError> {
        let data = self
            .github
            .graphql(reader, REPOSITORY_OF_QUERY, json!({ "id": comment_id }))
            .await?;
        Ok(data["node"]["discussion"]["repository"]["nameWithOwner"]
            .as_str()
            .map(str::to_owned))
    }

    async fn edit_comment(
        &self,
        reader: &str,
        comment_id: &str,
        body: &CommentBody,
    ) -> Result<(), DiscussionError> {
        self.github
            .graphql(
                reader,
                EDIT_MUTATION,
                json!({ "id": comment_id, "body": body.as_str() }),
            )
            .await?;
        Ok(())
    }

    async fn delete_comment(&self, reader: &str, comment_id: &str) -> Result<(), DiscussionError> {
        self.github
            .graphql(reader, DELETE_MUTATION, json!({ "id": comment_id }))
            .await?;
        Ok(())
    }

    async fn set_reaction(
        &self,
        reader: &str,
        comment_id: &str,
        kind: ReactionKind,
        on: bool,
    ) -> Result<(), DiscussionError> {
        let mutation = if on { REACT_MUTATION } else { UNREACT_MUTATION };
        self.github
            .graphql(
                reader,
                mutation,
                json!({ "id": comment_id, "content": kind }),
            )
            .await?;
        Ok(())
    }
}

/// `signed_in` says the answer was asked with a reader's token, so "mine" and "can edit" are
/// about them; asked as the site, they would be about the App.
fn thread_from(node: &Value, signed_in: bool) -> Option<Thread> {
    let comments = &node["comments"];
    Some(Thread {
        id: node["id"].as_str()?.to_owned(),
        url: node["url"].as_str()?.to_owned(),
        locked: node["locked"] == true,
        total_top_level: count_of(&comments["totalCount"]),
        comments: comments["nodes"]
            .as_array()?
            .iter()
            .filter_map(|comment| comment_from(comment, signed_in))
            .collect(),
    })
}

fn comment_from(node: &Value, signed_in: bool) -> Option<ThreadComment> {
    let text = |key: &str| node[key].as_str().map(str::to_owned);
    let author = &node["author"];
    let created_at = OffsetDateTime::parse(
        node["createdAt"].as_str()?,
        &time::format_description::well_known::Rfc3339,
    )
    .ok()?;
    Some(ThreadComment {
        id: text("id")?,
        author: author["login"].as_str().map(|login| Person {
            login: login.to_owned(),
            url: author["url"].as_str().unwrap_or_default().to_owned(),
        }),
        markdown: text("body")?,
        created_at,
        url: text("url")?,
        upvotes: count_of(&node["upvoteCount"]),
        reactions: node["reactionGroups"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|group| {
                let kind = ReactionKind::deserialize(&group["content"]).ok()?;
                let count = count_of(&group["reactors"]["totalCount"]);
                (count > 0).then_some(Reaction {
                    kind,
                    count,
                    mine: signed_in && group["viewerHasReacted"] == true,
                })
            })
            .collect(),
        can_edit: signed_in && node["viewerCanUpdate"] == true,
        can_delete: signed_in && node["viewerCanDelete"] == true,
        removed: node["isMinimized"] == true || !node["deletedAt"].is_null(),
        replies: node["replies"]["nodes"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|reply| comment_from(reply, signed_in))
            .collect(),
    })
}

fn recent_discussion(node: &Value, owner: &str) -> Option<RecentDiscussion> {
    let comments = &node["comments"];
    let last_word = comments["nodes"][0]["author"]["login"]
        .as_str()
        .or_else(|| node["author"]["login"].as_str());
    Some(RecentDiscussion {
        title: node["title"].as_str()?.to_owned(),
        url: node["url"].as_str()?.to_owned(),
        comments: count_of(&comments["totalCount"]),
        // A thread the site opened and nobody has written in is not waiting for anyone.
        awaiting_reply: count_of(&comments["totalCount"]) > 0
            && last_word.is_some_and(|login| !login.eq_ignore_ascii_case(owner)),
        updated_at: OffsetDateTime::parse(
            node["updatedAt"].as_str()?,
            &time::format_description::well_known::Rfc3339,
        )
        .ok()?,
    })
}

fn count_of(value: &Value) -> u32 {
    value
        .as_u64()
        .and_then(|number| u32::try_from(number).ok())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(minimized: bool) -> Value {
        json!({
            "id": "D_1", "url": "https://github.com/o/r/discussions/1", "locked": false,
            "comments": { "totalCount": 1, "nodes": [{
                "id": "DC_1", "body": "Nice", "createdAt": "2026-12-22T10:00:00Z",
                "url": "https://github.com/o/r/discussions/1#discussioncomment-1",
                "isMinimized": minimized, "deletedAt": null,
                "viewerCanUpdate": true, "viewerCanDelete": true, "upvoteCount": 3,
                "author": { "login": "ana", "url": "https://github.com/ana" },
                "reactionGroups": [
                    { "content": "THUMBS_UP", "viewerHasReacted": true, "reactors": { "totalCount": 2 } },
                    { "content": "EYES", "viewerHasReacted": false, "reactors": { "totalCount": 0 } }
                ],
                "replies": { "nodes": [] }
            }]}
        })
    }

    #[test]
    fn a_reader_sees_their_own_reactions_and_rights() {
        let thread = thread_from(&answer(false), true).unwrap();

        let comment = &thread.comments[0];
        assert!(comment.can_edit && comment.can_delete);
        assert_eq!(comment.upvotes, 3);
        assert_eq!(
            comment.reactions,
            [Reaction {
                kind: ReactionKind::ThumbsUp,
                count: 2,
                mine: true
            }]
        );
    }

    #[test]
    fn the_sites_own_rights_are_never_shown_to_a_signed_out_reader() {
        let thread = thread_from(&answer(false), false).unwrap();

        let comment = &thread.comments[0];
        assert!(!comment.can_edit && !comment.can_delete && !comment.reactions[0].mine);
    }

    #[test]
    fn a_minimized_comment_is_marked_removed() {
        assert!(thread_from(&answer(true), false).unwrap().comments[0].removed);
    }

    #[test]
    fn a_thread_nobody_wrote_in_is_not_awaiting_a_reply() {
        let node = json!({
            "title": "Queues", "url": "u", "updatedAt": "2026-12-22T10:00:00Z",
            "author": { "login": "my-app" }, "comments": { "totalCount": 0, "nodes": [] }
        });
        assert!(!recent_discussion(&node, "owner").unwrap().awaiting_reply);
    }
}
