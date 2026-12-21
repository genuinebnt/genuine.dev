//! What a saved version of a document carries besides its text (Refresh30 M308): the name the
//! author gave it and who made it.

use super::DomainError;

/// Short enough to stay one line in the History list.
pub const MAX_REVISION_NAME: usize = 60;

/// A version's name, one line: "Before the rewrite".
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RevisionName(String);

impl RevisionName {
    /// Runs of whitespace fold to one space. Empty text is an error: clearing a name is its own
    /// request, not a blank name.
    pub fn parse(text: &str) -> Result<Self, DomainError> {
        let name = text.split_whitespace().collect::<Vec<_>>().join(" ");
        if name.is_empty() {
            return Err(DomainError::Validation(
                "a version name needs some text".to_owned(),
            ));
        }
        if name.chars().count() > MAX_REVISION_NAME {
            return Err(DomainError::Validation(format!(
                "a version name is at most {MAX_REVISION_NAME} characters"
            )));
        }
        Ok(Self(name))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// Who a version came from. The assistant's edits are marked so the author can tell them apart.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum RevisionAuthor {
    #[default]
    You,
    Assistant,
}

impl RevisionAuthor {
    pub fn as_str(self) -> &'static str {
        match self {
            RevisionAuthor::You => "you",
            RevisionAuthor::Assistant => "assistant",
        }
    }

    /// Anything but "assistant" is the author's own: a client can't claim another identity.
    pub fn from_request(text: Option<&str>) -> Self {
        match text {
            Some("assistant") => RevisionAuthor::Assistant,
            _ => RevisionAuthor::You,
        }
    }
}

/// How a revision came to be, which is what "what did the assistant change" and Undo-a-run read.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum RevisionSource {
    /// The owner pressed Save (or a flow the owner started, such as an import).
    #[default]
    Owner,
    /// The editor saved a draft by itself.
    Autosave,
    /// The owner put an earlier version back from History.
    Restore,
    /// The assistant made the change.
    Agent,
}

impl RevisionSource {
    pub fn as_str(self) -> &'static str {
        match self {
            RevisionSource::Owner => "owner",
            RevisionSource::Autosave => "autosave",
            RevisionSource::Restore => "restore",
            RevisionSource::Agent => "agent",
        }
    }

    /// What a client may say about its own save. `agent` is never taken from the client: the server decides that from the
    /// assistant's run header, so a browser cannot pass its edits off as the assistant's or the reverse.
    pub fn from_client(text: Option<&str>) -> Self {
        match text {
            Some("autosave") => RevisionSource::Autosave,
            Some("restore") => RevisionSource::Restore,
            _ => RevisionSource::Owner,
        }
    }

    /// Reads a stored value; an unknown one is the owner's, the column's default.
    pub fn from_stored(text: &str) -> Self {
        match text {
            "autosave" => RevisionSource::Autosave,
            "restore" => RevisionSource::Restore,
            "agent" => RevisionSource::Agent,
            _ => RevisionSource::Owner,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_client_can_say_autosave_or_restore_but_never_agent() {
        assert_eq!(
            RevisionSource::from_client(Some("autosave")),
            RevisionSource::Autosave
        );
        assert_eq!(
            RevisionSource::from_client(Some("restore")),
            RevisionSource::Restore
        );
        assert_eq!(
            RevisionSource::from_client(Some("agent")),
            RevisionSource::Owner
        );
        assert_eq!(RevisionSource::from_client(None), RevisionSource::Owner);
    }

    #[test]
    fn folds_whitespace_in_a_name() {
        assert_eq!(
            RevisionName::parse("  Before  the\nrewrite ")
                .unwrap()
                .as_str(),
            "Before the rewrite"
        );
    }

    #[test]
    fn rejects_an_empty_name_and_one_past_the_limit() {
        assert!(RevisionName::parse("  ").is_err());
        assert!(RevisionName::parse(&"x".repeat(MAX_REVISION_NAME)).is_ok());
        assert!(RevisionName::parse(&"x".repeat(MAX_REVISION_NAME + 1)).is_err());
    }

    #[test]
    fn an_unknown_author_is_the_author_themselves() {
        assert_eq!(
            RevisionAuthor::from_request(Some("assistant")),
            RevisionAuthor::Assistant
        );
        assert_eq!(
            RevisionAuthor::from_request(Some("root")),
            RevisionAuthor::You
        );
        assert_eq!(RevisionAuthor::from_request(None), RevisionAuthor::You);
    }
}
