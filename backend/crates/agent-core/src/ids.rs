//! Identifiers. Each is a newtype so a run id cannot be passed where a call id is expected, and the
//! string-backed ones are validated on construction ("parse, don't validate").

use std::fmt;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Why an identifier string was refused.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum IdError {
    /// The string was empty.
    #[error("identifier is empty")]
    Empty,
    /// The string was longer than the limit.
    #[error("identifier is longer than {0} characters")]
    TooLong(usize),
    /// The string contained a character outside the allowed set.
    #[error("identifier contains {0:?}, which is not allowed")]
    BadChar(char),
}

/// Identifies one run (one send of a message and everything the assistant does for it).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(transparent)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct RunId(pub Uuid);

impl fmt::Display for RunId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// Identifies one tool call inside a run. Models choose these strings, so only the length is checked.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(transparent)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct CallId(String);

const CALL_ID_MAX: usize = 128;

impl CallId {
    /// Accepts any non-empty string of at most 128 characters.
    pub fn new(value: impl Into<String>) -> Result<Self, IdError> {
        let value = value.into();
        if value.is_empty() {
            return Err(IdError::Empty);
        }
        if value.chars().count() > CALL_ID_MAX {
            return Err(IdError::TooLong(CALL_ID_MAX));
        }
        Ok(Self(value))
    }

    /// The identifier as text.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

fn validate_name(value: &str, max: usize, extra: &[char]) -> Result<(), IdError> {
    if value.is_empty() {
        return Err(IdError::Empty);
    }
    if value.len() > max {
        return Err(IdError::TooLong(max));
    }
    for c in value.chars() {
        let allowed = c.is_ascii_lowercase() || c.is_ascii_digit() || extra.contains(&c);
        if !allowed {
            return Err(IdError::BadChar(c));
        }
    }
    Ok(())
}

/// Names a role (a kind of helper, such as `writer` or `reviewer`). Lowercase letters, digits, `-` and `_`.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema), schemars(with = "String", extend("pattern" = "^[a-z0-9_-]{1,64}$")))]
pub struct RoleId(String);

impl RoleId {
    /// Validates and wraps a role name.
    pub fn new(value: impl Into<String>) -> Result<Self, IdError> {
        let value = value.into();
        validate_name(&value, 64, &['-', '_'])?;
        Ok(Self(value))
    }

    /// The role name as text.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for RoleId {
    type Error = IdError;
    fn try_from(value: String) -> Result<Self, Self::Error> {
        Self::new(value)
    }
}

impl From<RoleId> for String {
    fn from(value: RoleId) -> Self {
        value.0
    }
}

/// Names a tool. Lowercase letters, digits, `_` and `.` (for namespaces such as `ui.snapshot`).
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema), schemars(with = "String", extend("pattern" = "^[a-z][a-z0-9_.]{0,63}$")))]
pub struct ToolName(String);

impl ToolName {
    /// Validates and wraps a tool name. The first character must be a letter.
    pub fn new(value: impl Into<String>) -> Result<Self, IdError> {
        let value = value.into();
        validate_name(&value, 64, &['_', '.'])?;
        if !value.starts_with(|c: char| c.is_ascii_lowercase()) {
            return Err(IdError::BadChar(value.chars().next().unwrap_or('?')));
        }
        Ok(Self(value))
    }

    /// The tool name as text.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for ToolName {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl TryFrom<String> for ToolName {
    type Error = IdError;
    fn try_from(value: String) -> Result<Self, Self::Error> {
        Self::new(value)
    }
}

impl From<ToolName> for String {
    fn from(value: ToolName) -> Self {
        value.0
    }
}

/// An opaque pointer to whatever a run is about. The core never interprets it; the host does.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Ref {
    /// What sort of thing it is, in the host's own vocabulary.
    pub kind: String,
    /// Which one, in the host's own vocabulary.
    pub id: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_tool_name_with_uppercase() {
        assert_eq!(ToolName::new("Get_draft"), Err(IdError::BadChar('G')));
    }

    #[test]
    fn a_role_name_has_room_for_64_characters_and_no_more() {
        assert!(RoleId::new("a".repeat(64)).is_ok());
        assert_eq!(RoleId::new("a".repeat(65)), Err(IdError::TooLong(64)));
    }

    #[test]
    fn rejects_tool_name_starting_with_a_digit() {
        assert!(ToolName::new("1tool").is_err());
    }

    #[test]
    fn accepts_namespaced_tool_name() {
        assert!(ToolName::new("ui.snapshot").is_ok());
    }

    #[test]
    fn rejects_empty_role() {
        assert_eq!(RoleId::new(""), Err(IdError::Empty));
    }

    #[test]
    fn deserialising_a_bad_role_fails() {
        assert!(serde_json::from_str::<RoleId>("\"Writer\"").is_err());
    }

    #[test]
    fn rejects_overlong_call_id() {
        assert_eq!(CallId::new("x".repeat(129)), Err(IdError::TooLong(128)));
    }
}
