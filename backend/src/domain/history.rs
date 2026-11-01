//! A published page's edit history as readers see it: one entry per saved
//! version, labelled by what changed. Revisions carry no author note, so the
//! label is derived from the versions themselves.

use serde::Serialize;
use time::OffsetDateTime;

/// One saved version of a document, oldest-to-newest order is up to the caller.
pub struct Version<'a> {
    pub saved_at: OffsetDateTime,
    pub title: &'a str,
    pub body_markdown: &'a str,
}

/// What a version changed relative to the one before it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "change", rename_all = "snake_case")]
pub enum Change {
    /// The first version.
    Created,
    /// The title changed.
    Retitled,
    /// The body grew or shrank by this many words.
    Resized { words: i64 },
    /// Same title and length, different words.
    Edited,
}

/// One entry in a page's history.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HistoryEntry {
    pub saved_at: OffsetDateTime,
    pub change: Change,
}

/// Labels `versions` (oldest first), returning entries newest first.
///
/// `starts_at_creation` says whether the oldest version is the document's
/// first. When older versions were pruned it isn't, and since there is
/// nothing to compare it against, it is left out rather than called "created".
pub fn page_history(versions: &[Version<'_>], starts_at_creation: bool) -> Vec<HistoryEntry> {
    let first = versions
        .first()
        .filter(|_| starts_at_creation)
        .map(|v| HistoryEntry {
            saved_at: v.saved_at,
            change: Change::Created,
        });
    let later = versions.windows(2).map(|pair| HistoryEntry {
        saved_at: pair[1].saved_at,
        change: change_between(&pair[0], &pair[1]),
    });
    let mut entries: Vec<HistoryEntry> = first.into_iter().chain(later).collect();
    entries.reverse();
    entries
}

fn change_between(before: &Version<'_>, after: &Version<'_>) -> Change {
    if before.title != after.title {
        return Change::Retitled;
    }
    let words = word_count(after.body_markdown) - word_count(before.body_markdown);
    if words == 0 {
        Change::Edited
    } else {
        Change::Resized { words }
    }
}

fn word_count(markdown: &str) -> i64 {
    i64::try_from(markdown.split_whitespace().count()).unwrap_or(i64::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::Duration;

    fn version<'a>(day: i64, title: &'a str, body: &'a str) -> Version<'a> {
        Version {
            saved_at: OffsetDateTime::UNIX_EPOCH + Duration::days(day),
            title,
            body_markdown: body,
        }
    }

    fn changes(entries: &[HistoryEntry]) -> Vec<Change> {
        entries.iter().map(|e| e.change.clone()).collect()
    }

    #[test]
    fn labels_each_version_against_the_one_before_newest_first() {
        let versions = [
            version(1, "Atomics", "one two"),
            version(2, "Atomics", "one two three four"),
            version(3, "Atomics cheat sheet", "one two three four"),
            version(4, "Atomics cheat sheet", "one two three"),
            version(5, "Atomics cheat sheet", "one two tree"),
        ];
        let entries = page_history(&versions, true);
        assert_eq!(
            changes(&entries),
            [
                Change::Edited,
                Change::Resized { words: -1 },
                Change::Retitled,
                Change::Resized { words: 2 },
                Change::Created,
            ]
        );
        assert_eq!(entries[0].saved_at, versions[4].saved_at);
    }

    #[test]
    fn leaves_out_the_oldest_version_when_earlier_ones_were_pruned() {
        let versions = [version(1, "A", "x"), version(2, "A", "x y")];
        assert_eq!(
            changes(&page_history(&versions, false)),
            [Change::Resized { words: 1 }]
        );
    }

    #[test]
    fn no_versions_means_no_history() {
        assert!(page_history(&[], true).is_empty());
    }
}
