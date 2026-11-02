//! Redirect rules: an old address that now answers with a permanent redirect to its
//! replacement. Written automatically when a document is renamed and by hand in Settings.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Prefixes the frontend never serves pages from; a rule from one of them could never fire.
const RESERVED_PREFIXES: [&str; 3] = ["/api", "/admin", "/_next"];

/// Where a rule came from: renames are the app's, manual rules are the owner's.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RedirectKind {
    Rename,
    Manual,
}

impl RedirectKind {
    pub fn as_str(self) -> &'static str {
        match self {
            RedirectKind::Rename => "rename",
            RedirectKind::Manual => "manual",
        }
    }

    pub fn parse(raw: &str) -> Result<Self, DomainError> {
        match raw {
            "rename" => Ok(RedirectKind::Rename),
            "manual" => Ok(RedirectKind::Manual),
            other => Err(DomainError::Validation(format!(
                "unknown redirect kind `{other}`"
            ))),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RedirectRule {
    pub from_path: String,
    pub to_path: String,
    pub kind: RedirectKind,
}

impl RedirectRule {
    /// Both addresses are site paths: they start with one `/`, carry no query or fragment,
    /// and lose a trailing slash so `/writing/x/` and `/writing/x` are one address.
    pub fn new(from: &str, to: &str, kind: RedirectKind) -> Result<Self, DomainError> {
        let from_path = normalise_path(from)?;
        let to_path = normalise_path(to)?;
        if from_path == "/" {
            return Err(DomainError::Validation(
                "the home page cannot be redirected".to_owned(),
            ));
        }
        if RESERVED_PREFIXES
            .iter()
            .any(|prefix| from_path == *prefix || from_path.starts_with(&format!("{prefix}/")))
        {
            return Err(DomainError::Validation(format!(
                "`{from_path}` is not a page address, so a redirect from it would never run"
            )));
        }
        if from_path == to_path {
            return Err(DomainError::Validation(
                "a redirect cannot point at itself".to_owned(),
            ));
        }
        Ok(Self {
            from_path,
            to_path,
            kind,
        })
    }
}

fn normalise_path(raw: &str) -> Result<String, DomainError> {
    let path = raw.trim();
    if !path.starts_with('/') || path.starts_with("//") {
        return Err(DomainError::Validation(format!(
            "`{path}` must be a site path starting with a single `/`"
        )));
    }
    if path.contains(['?', '#']) || path.chars().any(char::is_whitespace) {
        return Err(DomainError::Validation(format!(
            "`{path}` must not contain a query, a fragment or spaces"
        )));
    }
    let trimmed = path.trim_end_matches('/');
    Ok(if trimmed.is_empty() { "/" } else { trimmed }.to_owned())
}

/// The chain of addresses a reader would be bounced through if `candidate` joined `existing`,
/// when that chain comes back to where it started; `None` when the rule is safe to add.
/// A rule already in `existing` with the candidate's own `from_path` is being replaced, so it is ignored.
pub fn find_loop(existing: &[RedirectRule], candidate: &RedirectRule) -> Option<Vec<String>> {
    let next: HashMap<&str, &str> = existing
        .iter()
        .filter(|rule| rule.from_path != candidate.from_path)
        .map(|rule| (rule.from_path.as_str(), rule.to_path.as_str()))
        .collect();

    let mut chain = vec![candidate.from_path.clone(), candidate.to_path.clone()];
    let mut here = candidate.to_path.as_str();
    // A chain cannot be longer than the rules that exist without revisiting an address.
    for _ in 0..=next.len() {
        if here == candidate.from_path {
            return Some(chain);
        }
        let &following = next.get(here)?;
        chain.push(following.to_owned());
        here = following;
    }
    // Looped somewhere that is not the candidate's own address: existing data was already bad.
    Some(chain)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(from: &str, to: &str) -> RedirectRule {
        RedirectRule::new(from, to, RedirectKind::Manual).unwrap()
    }

    #[test]
    fn drops_trailing_slash_so_one_address_has_one_rule() {
        assert_eq!(
            rule("/writing/old/", "/writing/new").from_path,
            "/writing/old"
        );
    }

    #[test]
    fn rejects_external_and_protocol_relative_targets() {
        assert!(RedirectRule::new("/a", "https://evil.example", RedirectKind::Manual).is_err());
        assert!(RedirectRule::new("/a", "//evil.example", RedirectKind::Manual).is_err());
    }

    #[test]
    fn rejects_query_fragment_and_reserved_sources() {
        assert!(RedirectRule::new("/a?x=1", "/b", RedirectKind::Manual).is_err());
        assert!(RedirectRule::new("/a", "/b#c", RedirectKind::Manual).is_err());
        assert!(RedirectRule::new("/api/posts", "/b", RedirectKind::Manual).is_err());
        assert!(RedirectRule::new("/admin", "/b", RedirectKind::Manual).is_err());
        assert!(RedirectRule::new("/", "/b", RedirectKind::Manual).is_err());
    }

    #[test]
    fn rejects_a_rule_pointing_at_itself() {
        assert!(RedirectRule::new("/a", "/a/", RedirectKind::Manual).is_err());
    }

    #[test]
    fn finds_a_two_step_loop() {
        let existing = [rule("/b", "/c"), rule("/c", "/a")];
        let chain = find_loop(&existing, &rule("/a", "/b")).unwrap();
        assert_eq!(chain, ["/a", "/b", "/c", "/a"]);
    }

    #[test]
    fn allows_a_chain_that_ends() {
        let existing = [rule("/b", "/c")];
        assert_eq!(find_loop(&existing, &rule("/a", "/b")), None);
    }

    #[test]
    fn replacing_a_rule_ignores_its_old_target() {
        let existing = [rule("/a", "/b"), rule("/b", "/c")];
        assert_eq!(find_loop(&existing, &rule("/a", "/c")), None);
    }
}
