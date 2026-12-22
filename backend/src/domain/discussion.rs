//! A post's GitHub Discussion as readers see it, and the few values checked before they reach GitHub.

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use crate::domain::DomainError;

/// The longest comment the site's composer accepts. GitHub takes more; a reader who needs it writes there.
pub const MAX_COMMENT_BYTES: usize = 8_000;

/// The repository whose Discussions hold the comments, as `owner/name`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RepoName {
    owner: String,
    name: String,
}

impl RepoName {
    pub fn parse(raw: &str) -> Result<Self, DomainError> {
        let part = |text: &str| {
            !text.is_empty()
                && text != "."
                && text != ".."
                && text
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        };
        match raw.trim().split_once('/') {
            Some((owner, name)) if part(owner) && part(name) => Ok(Self {
                owner: owner.to_owned(),
                name: name.to_owned(),
            }),
            _ => Err(DomainError::Validation(
                "the repository must look like owner/name".to_owned(),
            )),
        }
    }

    pub fn owner(&self) -> &str {
        &self.owner
    }

    pub fn name(&self) -> &str {
        &self.name
    }
}

impl std::fmt::Display for RepoName {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}/{}", self.owner, self.name)
    }
}

/// A page on this site that signing in may come back to. Anything that could leave the site is
/// replaced by the home page, so the sign-in link cannot be used to redirect elsewhere.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReturnPath(String);

impl ReturnPath {
    pub fn parse(raw: &str) -> Self {
        let local = raw.len() <= 512
            && raw.starts_with('/')
            && !raw.starts_with("//")
            && !raw.chars().any(|c| c == '\\' || c.is_control() || c == ' ');
        Self(if local {
            raw.to_owned()
        } else {
            "/".to_owned()
        })
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// The text of a comment typed on the site.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommentBody(String);

impl CommentBody {
    pub fn parse(raw: &str) -> Result<Self, DomainError> {
        let text = raw.trim();
        if text.is_empty() {
            return Err(DomainError::Validation("write something first".to_owned()));
        }
        if text.len() > MAX_COMMENT_BYTES {
            return Err(DomainError::Validation(format!(
                "a comment is at most {MAX_COMMENT_BYTES} characters"
            )));
        }
        Ok(Self(text.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// The eight reactions GitHub offers, under its own names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ReactionKind {
    ThumbsUp,
    ThumbsDown,
    Laugh,
    Hooray,
    Confused,
    Heart,
    Rocket,
    Eyes,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Person {
    pub login: String,
    pub url: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reaction {
    pub kind: ReactionKind,
    pub count: u32,
    /// The signed-in reader is one of them.
    pub mine: bool,
}

/// One comment or reply, with its Markdown as its author wrote it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ThreadComment {
    pub id: String,
    /// `None` when the account was deleted.
    pub author: Option<Person>,
    pub markdown: String,
    pub created_at: OffsetDateTime,
    pub url: String,
    pub upvotes: u32,
    pub reactions: Vec<Reaction>,
    pub can_edit: bool,
    pub can_delete: bool,
    /// Hidden or deleted on GitHub: its words are not shown.
    pub removed: bool,
    pub replies: Vec<ThreadComment>,
}

/// A post's thread.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Thread {
    pub id: String,
    pub url: String,
    pub locked: bool,
    /// Top-level comments on GitHub, including any beyond those fetched.
    pub total_top_level: u32,
    pub comments: Vec<ThreadComment>,
}

impl Thread {
    /// Drops what moderation removed. A removed comment that has replies stays as an empty
    /// place, so the replies still make sense.
    pub fn without_removed(mut self) -> Self {
        for comment in &mut self.comments {
            comment.replies.retain(|reply| !reply.removed);
            if comment.removed {
                comment.markdown.clear();
                comment.reactions.clear();
                comment.upvotes = 0;
            }
        }
        self.comments
            .retain(|comment| !comment.removed || !comment.replies.is_empty());
        self
    }

    /// Comments and replies a reader can read.
    pub fn readable(&self) -> usize {
        self.comments
            .iter()
            .map(|comment| usize::from(!comment.removed) + comment.replies.len())
            .sum()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn comment(id: &str, removed: bool, replies: Vec<ThreadComment>) -> ThreadComment {
        ThreadComment {
            id: id.to_owned(),
            author: None,
            markdown: "words".to_owned(),
            created_at: OffsetDateTime::UNIX_EPOCH,
            url: String::new(),
            upvotes: 2,
            reactions: Vec::new(),
            can_edit: false,
            can_delete: false,
            removed,
            replies,
        }
    }

    #[test]
    fn a_hidden_comment_without_replies_disappears_and_one_with_replies_keeps_its_place() {
        let thread = Thread {
            id: "D_1".to_owned(),
            url: String::new(),
            locked: false,
            total_top_level: 3,
            comments: vec![
                comment("gone", true, vec![]),
                comment("kept-place", true, vec![comment("reply", false, vec![])]),
                comment("shown", false, vec![comment("hidden-reply", true, vec![])]),
            ],
        }
        .without_removed();

        let ids: Vec<&str> = thread.comments.iter().map(|c| c.id.as_str()).collect();
        assert_eq!(ids, ["kept-place", "shown"]);
        assert_eq!(thread.comments[0].markdown, "");
        assert!(thread.comments[1].replies.is_empty());
        assert_eq!(thread.readable(), 2);
    }

    #[test]
    fn a_repository_is_owner_slash_name_and_nothing_else() {
        assert_eq!(
            RepoName::parse(" genuinebnt/blog-comments ")
                .unwrap()
                .to_string(),
            "genuinebnt/blog-comments"
        );
        for bad in ["blog", "a/b/c", "a/", "/b", "a/..", "a b/c", "a/b?x"] {
            assert!(RepoName::parse(bad).is_err(), "{bad} was accepted");
        }
    }

    #[test]
    fn signing_in_returns_only_to_a_page_of_this_site() {
        assert_eq!(
            ReturnPath::parse("/writing/queues#comments").as_str(),
            "/writing/queues#comments"
        );
        for outside in [
            "https://evil.example/",
            "//evil.example",
            "/\\evil.example",
            "writing",
            "/a b",
            "/a\nSet-Cookie: x",
        ] {
            assert_eq!(ReturnPath::parse(outside).as_str(), "/", "{outside}");
        }
    }

    #[test]
    fn a_comment_is_trimmed_and_neither_empty_nor_too_long() {
        assert_eq!(CommentBody::parse("  hi \n").unwrap().as_str(), "hi");
        assert!(CommentBody::parse("   ").is_err());
        assert!(CommentBody::parse(&"x".repeat(MAX_COMMENT_BYTES + 1)).is_err());
    }

    #[test]
    fn reaction_names_are_githubs() {
        let name = serde_json::to_value(ReactionKind::ThumbsUp).unwrap();
        assert_eq!(name, "THUMBS_UP");
    }
}
