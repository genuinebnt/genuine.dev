//! What one newsletter subscriber chose to get, in the owner's words.

use super::DigestCadence;

/// The choices a subscriber made at sign-up or from an email's footer.
#[derive(Debug, Clone, Default)]
pub struct SubscriptionChoices {
    pub all_posts: bool,
    /// The topics they narrowed to, by label; empty means every topic.
    pub topics: Vec<String>,
    /// How often the digest goes out, when they take it and it is offered.
    pub digest: Option<DigestCadence>,
    /// The series they follow, by name.
    pub series: Vec<String>,
}

impl SubscriptionChoices {
    /// "Every post", "Systems and Security only", "Weekly digest", "Only the series Crafting a parser".
    pub fn describe(&self) -> String {
        let posts = match (self.all_posts, self.topics.as_slice()) {
            (true, []) => None,
            (true, topics) => Some(format!("{} only", in_words(topics))),
            (false, _) => None,
        };
        let series = match self.series.as_slice() {
            [] => None,
            [one] => Some(format!("the series {one}")),
            many => Some(format!("the series {}", in_words(many))),
        };
        let narrowed = match (self.all_posts, posts, series) {
            (true, None, _) => None,
            (true, Some(posts), None) => Some(posts),
            (true, Some(posts), Some(series)) => Some(format!("{posts}, and {series}")),
            (false, _, Some(series)) => Some(format!("Only {series}")),
            (false, _, None) => Some("Nothing now: the series they followed is gone".to_owned()),
        };
        let digest = self.digest.map(|cadence| match cadence {
            DigestCadence::Weekly => "Weekly digest",
            DigestCadence::Monthly => "Monthly digest",
        });
        match (digest, narrowed) {
            (None, None) => "Every post".to_owned(),
            (None, Some(narrowed)) => narrowed,
            (Some(digest), None) => digest.to_owned(),
            (Some(digest), Some(narrowed)) => format!("{digest}: {narrowed}"),
        }
    }
}

fn in_words(names: &[String]) -> String {
    match names {
        [] => String::new(),
        [one] => one.clone(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    }
}

/// One field of a CSV file. A field a spreadsheet would run as a formula is made plain text first: an address is
/// whatever a stranger typed into the sign-up form.
pub fn csv_field(value: &str) -> String {
    let guard = if value.starts_with(['=', '+', '-', '@', '\t', '\r']) {
        "'"
    } else {
        ""
    };
    format!("\"{guard}{}\"", value.replace('"', "\"\""))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(names: &[&str]) -> Vec<String> {
        names.iter().map(|name| (*name).to_owned()).collect()
    }

    #[test]
    fn choices_read_as_the_owner_would_say_them() {
        let every_post = SubscriptionChoices {
            all_posts: true,
            ..Default::default()
        };
        assert_eq!(every_post.describe(), "Every post");
        let two_topics = SubscriptionChoices {
            topics: names(&["Systems", "Security"]),
            ..every_post.clone()
        };
        assert_eq!(two_topics.describe(), "Systems and Security only");
        let digest = SubscriptionChoices {
            digest: Some(DigestCadence::Weekly),
            ..every_post.clone()
        };
        assert_eq!(digest.describe(), "Weekly digest");
        let follower = SubscriptionChoices {
            series: names(&["Crafting a parser"]),
            ..Default::default()
        };
        assert_eq!(follower.describe(), "Only the series Crafting a parser");
        // Following a series adds nothing to someone who already gets every post.
        let both = SubscriptionChoices {
            series: names(&["Crafting a parser"]),
            ..every_post
        };
        assert_eq!(both.describe(), "Every post");
    }

    #[test]
    fn a_csv_field_keeps_its_quotes_and_never_starts_a_formula() {
        assert_eq!(csv_field("ana@example.com"), "\"ana@example.com\"");
        assert_eq!(csv_field("Only \"Raft\""), "\"Only \"\"Raft\"\"\"");
        assert_eq!(
            csv_field("=cmd|'/c calc'!a@b.c"),
            "\"'=cmd|'/c calc'!a@b.c\""
        );
    }
}
