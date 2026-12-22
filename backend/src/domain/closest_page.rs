//! Which page a mistyped or outdated address most likely meant.

use std::collections::BTreeSet;

/// Shared letter triples below which a match says nothing: "raft" sits inside "draft-ideas".
const MIN_SHARED: usize = 5;
/// How much of the shorter address the longer one must hold.
const MIN_CONTAINED: f64 = 0.7;

/// The address among `live` that `missing` most likely meant, or none: no suggestion is better than a wrong one. Both
/// are compared by the letters of their last part, so a word left out or added in between still matches.
pub fn closest_page<'a>(missing: &str, live: impl IntoIterator<Item = &'a str>) -> Option<&'a str> {
    let wanted = triples(missing);
    live.into_iter()
        .filter_map(|address| {
            let held = triples(address);
            let shared = wanted.intersection(&held).count();
            let contained = shared as f64 / wanted.len().min(held.len()).max(1) as f64;
            // Of two addresses that hold all of it, the one with the least besides is the closer.
            let alike = 2.0 * shared as f64 / (wanted.len() + held.len()).max(1) as f64;
            (shared >= MIN_SHARED && contained >= MIN_CONTAINED).then_some((address, alike))
        })
        .max_by(|(_, a), (_, b)| a.total_cmp(b))
        .map(|(address, _)| address)
}

fn triples(address: &str) -> BTreeSet<[char; 3]> {
    let name = address.trim_end_matches('/').rsplit('/').next();
    let letters: Vec<char> = name
        .unwrap_or_default()
        .chars()
        .filter(|letter| letter.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect();
    letters.windows(3).map(|w| [w[0], w[1], w[2]]).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const LIVE: [&str; 5] = [
        "/writing/writing-a-lock-free-queue",
        "/writing/raft-leader-election",
        "/writing/raft-log-replication",
        "/writing/draft-ideas",
        "/about",
    ];

    fn closest(missing: &str) -> Option<&'static str> {
        closest_page(missing, LIVE)
    }

    #[test]
    fn finds_the_page_when_words_or_hyphens_were_left_out() {
        assert_eq!(closest("/writing/lockfree-queue"), Some(LIVE[0]));
        assert_eq!(closest("/writing/raft-election"), Some(LIVE[1]));
    }

    #[test]
    fn finds_the_page_when_the_old_address_said_more() {
        assert_eq!(
            closest("/writing/raft-log-replication-part-2/"),
            Some(LIVE[2])
        );
    }

    #[test]
    fn suggests_nothing_for_an_address_that_only_looks_like_a_page() {
        assert_eq!(closest("/writing/feed.php"), None);
        assert_eq!(closest("/writing/raft"), None);
    }

    #[test]
    fn of_two_pages_that_hold_it_the_closer_one_wins() {
        let live = ["/writing/btree-pages-in-depth", "/writing/btree-pages"];
        assert_eq!(closest_page("/writing/b-tree-page", live), Some(live[1]));
    }
}
