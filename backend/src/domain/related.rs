//! Which posts to suggest after an article, and why.

/// Why a post is suggested. Ordered strongest first, so a post that qualifies
/// several ways is explained by the most concrete one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RelatedReason {
    SameSeries,
    /// Both posts link to this many of the same targets.
    SharedLinks(u32),
    /// Nearest in embedding space, with nothing authored in common.
    CloseInMeaning,
    /// Only a tag in common — the fallback for posts without an embedding.
    SharedTag(String),
}

impl RelatedReason {
    /// The one-line explanation shown under the suggestion.
    pub fn label(&self) -> String {
        match self {
            Self::SameSeries => "same series".to_owned(),
            Self::SharedLinks(1) => "shares 1 link".to_owned(),
            Self::SharedLinks(count) => format!("shares {count} links"),
            Self::CloseInMeaning => "close in meaning".to_owned(),
            Self::SharedTag(tag) => format!("tagged #{tag}"),
        }
    }

    /// Picks the most concrete reason a vector neighbour qualifies.
    pub fn for_neighbour(same_series: bool, shared_links: u32) -> Self {
        if same_series {
            Self::SameSeries
        } else if shared_links > 0 {
            Self::SharedLinks(shared_links)
        } else {
            Self::CloseInMeaning
        }
    }
}

/// A suggested post.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Related {
    pub slug: String,
    pub title: String,
    pub reason: RelatedReason,
}

/// Vector neighbours (nearest first) lead; tag matches fill the remaining
/// slots, skipping posts already chosen.
pub fn merge_related(
    vector_neighbours: Vec<Related>,
    tag_matches: Vec<Related>,
    limit: usize,
) -> Vec<Related> {
    let mut merged = Vec::with_capacity(limit);
    for candidate in vector_neighbours.into_iter().chain(tag_matches) {
        if merged.len() == limit {
            break;
        }
        if !merged
            .iter()
            .any(|chosen: &Related| chosen.slug == candidate.slug)
        {
            merged.push(candidate);
        }
    }
    merged
}

#[cfg(test)]
mod tests {
    use super::*;

    fn related(slug: &str, reason: RelatedReason) -> Related {
        Related {
            slug: slug.to_owned(),
            title: slug.to_owned(),
            reason,
        }
    }

    fn slugs(list: &[Related]) -> Vec<&str> {
        list.iter().map(|r| r.slug.as_str()).collect()
    }

    #[test]
    fn vector_neighbours_come_before_tag_matches() {
        let merged = merge_related(
            vec![related("near", RelatedReason::CloseInMeaning)],
            vec![related("tagged", RelatedReason::SharedTag("rust".into()))],
            4,
        );
        assert_eq!(slugs(&merged), ["near", "tagged"]);
    }

    #[test]
    fn a_post_without_an_embedding_gets_tag_matches() {
        let merged = merge_related(
            vec![],
            vec![related("tagged", RelatedReason::SharedTag("rust".into()))],
            4,
        );
        assert_eq!(slugs(&merged), ["tagged"]);
    }

    #[test]
    fn a_post_found_both_ways_keeps_its_vector_reason() {
        let merged = merge_related(
            vec![related("both", RelatedReason::SharedLinks(2))],
            vec![related("both", RelatedReason::SharedTag("rust".into()))],
            4,
        );
        assert_eq!(merged, [related("both", RelatedReason::SharedLinks(2))]);
    }

    #[test]
    fn stops_at_the_limit() {
        let neighbours = (0..5)
            .map(|n| related(&format!("p{n}"), RelatedReason::CloseInMeaning))
            .collect();
        assert_eq!(merge_related(neighbours, vec![], 3).len(), 3);
    }

    #[test]
    fn series_outranks_links_which_outrank_meaning() {
        assert_eq!(
            RelatedReason::for_neighbour(true, 5),
            RelatedReason::SameSeries
        );
        assert_eq!(
            RelatedReason::for_neighbour(false, 3),
            RelatedReason::SharedLinks(3)
        );
        assert_eq!(
            RelatedReason::for_neighbour(false, 0),
            RelatedReason::CloseInMeaning
        );
    }

    #[test]
    fn labels_pluralise_links() {
        assert_eq!(RelatedReason::SharedLinks(1).label(), "shares 1 link");
        assert_eq!(RelatedReason::SharedLinks(3).label(), "shares 3 links");
    }
}
