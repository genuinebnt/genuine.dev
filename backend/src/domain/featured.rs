//! The articles Home features, in the order the owner arranged them: the first fills the
//! lead card, the next three the side. One ordered list is the only record of "featured", so
//! the Settings page, the editor's switch and Home itself can't disagree.

use serde::{Deserialize, Serialize};

use super::{DomainError, Slug};

/// Home shows four cards; the list may hold a few spares so a removal doesn't empty a slot.
pub const MAX_FEATURED: usize = 12;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct FeaturedPosts {
    #[serde(default)]
    pub slugs: Vec<String>,
}

impl FeaturedPosts {
    /// Where the list lives in `site_settings`.
    pub const SETTINGS_KEY: &'static str = "home_featured";

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.slugs.len() > MAX_FEATURED {
            return Err(DomainError::Validation(format!(
                "at most {MAX_FEATURED} featured articles"
            )));
        }
        let mut seen = std::collections::HashSet::new();
        for slug in &self.slugs {
            Slug::parse(slug)
                .map_err(|_| DomainError::Validation(format!("`{slug}` is not a valid slug")))?;
            if !seen.insert(slug.as_str()) {
                return Err(DomainError::Validation(format!("`{slug}` is listed twice")));
            }
        }
        Ok(())
    }

    /// Home's row cannot take another article.
    pub fn is_full(&self) -> bool {
        self.slugs.len() >= MAX_FEATURED
    }

    /// Keeps a renamed article's place in the list.
    pub fn rename(&mut self, old: &str, new: &str) {
        for slug in &mut self.slugs {
            if slug == old {
                *slug = new.to_owned();
            }
        }
    }

    /// Features `slug` at the end of the list, or removes it. Already in the wanted state is a no-op.
    pub fn set_featured(&mut self, slug: &str, featured: bool) {
        let present = self.slugs.iter().any(|s| s == slug);
        match (featured, present) {
            (true, false) => self.slugs.push(slug.to_owned()),
            (false, true) => self.slugs.retain(|s| s != slug),
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn list(slugs: &[&str]) -> FeaturedPosts {
        FeaturedPosts {
            slugs: slugs.iter().map(|s| (*s).to_owned()).collect(),
        }
    }

    #[test]
    fn rename_keeps_the_articles_position() {
        let mut posts = list(&["a", "b", "c"]);
        posts.rename("b", "b2");
        assert_eq!(posts.slugs, ["a", "b2", "c"]);
    }

    #[test]
    fn rejects_a_slug_listed_twice() {
        assert!(list(&["a", "b", "a"]).validate().is_err());
    }

    #[test]
    fn rejects_a_malformed_slug() {
        assert!(list(&["Not A Slug"]).validate().is_err());
    }

    #[test]
    fn rejects_more_than_the_cap() {
        let many: Vec<String> = (0..=MAX_FEATURED).map(|i| format!("post-{i}")).collect();
        assert!(FeaturedPosts { slugs: many }.validate().is_err());
    }

    #[test]
    fn featuring_appends_and_keeps_existing_order() {
        let mut posts = list(&["a", "b"]);
        posts.set_featured("c", true);
        posts.set_featured("a", true);
        assert_eq!(posts, list(&["a", "b", "c"]));
    }

    #[test]
    fn unfeaturing_removes_only_that_slug() {
        let mut posts = list(&["a", "b", "c"]);
        posts.set_featured("b", false);
        posts.set_featured("zzz", false);
        assert_eq!(posts, list(&["a", "c"]));
    }
}
