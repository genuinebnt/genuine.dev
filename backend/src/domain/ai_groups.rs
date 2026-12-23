//! The names the AI page of Analytics puts on what used the model (docs/redesign/AiUsage.html). Several stored features are
//! one thing to the owner, such as rewriting and continuing a draft, so the page speaks of groups.

/// A group: its key in the address and the API, its name on the page, and the `ai_calls.feature` values it covers.
#[derive(Debug, PartialEq, Eq)]
pub struct AiGroup {
    pub key: &'static str,
    pub name: &'static str,
    features: &'static [&'static str],
}

/// Every feature that sends a request to a model. Reference and web searches are not here: they ask other sites, and their
/// rows only count against a daily limit.
pub const AI_GROUPS: [AiGroup; 10] = [
    AiGroup {
        key: "assistant",
        name: "Assistant",
        features: &["agent", "ask"],
    },
    AiGroup {
        key: "search",
        name: "Search by meaning",
        features: &["embeddings", "passages"],
    },
    AiGroup {
        key: "editor",
        name: "Editor help",
        features: &["rewrite", "continue"],
    },
    AiGroup {
        key: "readers",
        name: "Readers’ questions",
        features: &["companion"],
    },
    AiGroup {
        key: "glossary",
        name: "Glossary drafts",
        features: &["glossary"],
    },
    AiGroup {
        key: "wording",
        name: "Insight wording",
        features: &["brief"],
    },
    AiGroup {
        key: "replies",
        name: "Reply drafts",
        features: &["reply"],
    },
    AiGroup {
        key: "numbers",
        name: "Questions about numbers",
        features: &["analytics"],
    },
    AiGroup {
        key: "pictures",
        name: "Pictures",
        features: &["image"],
    },
    AiGroup {
        key: "tests",
        name: "Connection tests",
        features: &["test"],
    },
];

impl AiGroup {
    pub fn by_key(key: &str) -> Option<&'static Self> {
        AI_GROUPS.iter().find(|group| group.key == key)
    }

    /// The groups' features beside their keys, as two columns a query can join on.
    pub fn columns() -> (Vec<&'static str>, Vec<&'static str>) {
        AI_GROUPS
            .iter()
            .flat_map(|group| group.features.iter().map(|feature| (*feature, group.key)))
            .unzip()
    }

    /// The keys of the groups whose name has a word that starts with `words`, for the log's search box: "raft" finds the
    /// post about Raft and not every draft.
    pub fn named(words: &str) -> Vec<&'static str> {
        let words = format!(" {}", words.to_lowercase());
        AI_GROUPS
            .iter()
            .filter(|group| format!(" {}", group.name.to_lowercase()).contains(&words))
            .map(|group| group.key)
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::AiFeature;

    #[test]
    fn every_switchable_feature_belongs_to_one_group() {
        let (features, _) = AiGroup::columns();
        for feature in AiFeature::ALL {
            let times = features.iter().filter(|key| **key == feature.key()).count();
            assert_eq!(times, 1, "{}", feature.key());
        }
    }

    #[test]
    fn a_group_is_found_by_the_start_of_a_word_of_its_name() {
        assert_eq!(AiGroup::named("MEANING"), ["search"]);
        assert!(AiGroup::named("raft").is_empty());
    }
}
