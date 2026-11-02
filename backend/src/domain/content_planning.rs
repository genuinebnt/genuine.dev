//! Content planning: ideas waiting for a date, and the publishing rhythm they are judged against.

use serde::Serialize;
use time::OffsetDateTime;

use super::DomainError;

const MAX_IDEA_TITLE: usize = 120;
const MAX_IDEA_NOTE: usize = 500;
/// Gaps between the newest posts only: a rhythm from three years ago says nothing about now.
const RECENT_POSTS_FOR_RHYTHM: usize = 10;

/// An unscheduled idea card on the calendar's ideas lane.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct IdeaDraft {
    pub title: String,
    pub topic: Option<String>,
    pub target_date: Option<time::Date>,
    pub note: String,
}

impl IdeaDraft {
    pub fn new(
        title: &str,
        topic: Option<&str>,
        target_date: Option<time::Date>,
        note: &str,
    ) -> Result<Self, DomainError> {
        let title = title.trim();
        if title.is_empty() {
            return Err(DomainError::Validation("an idea needs a title".to_owned()));
        }
        if title.chars().count() > MAX_IDEA_TITLE {
            return Err(DomainError::Validation(format!(
                "an idea title is at most {MAX_IDEA_TITLE} characters"
            )));
        }
        let note = note.trim();
        if note.chars().count() > MAX_IDEA_NOTE {
            return Err(DomainError::Validation(format!(
                "an idea note is at most {MAX_IDEA_NOTE} characters"
            )));
        }
        Ok(Self {
            title: title.to_owned(),
            topic: topic
                .map(|t| t.trim().to_lowercase())
                .filter(|t| !t.is_empty()),
            target_date,
            note: note.to_owned(),
        })
    }
}

/// How the owner's publishing rhythm looks today.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Cadence {
    /// Whole days since the newest published post; `None` before the first post.
    pub days_since_last: Option<i64>,
    /// Median whole days between the newest posts; `None` until there are two posts to compare.
    pub usual_gap_days: Option<i64>,
}

/// `published` in any order; only the newest [`RECENT_POSTS_FOR_RHYTHM`] set the rhythm.
pub fn cadence(published: &[OffsetDateTime], now: OffsetDateTime) -> Cadence {
    let mut newest_first: Vec<OffsetDateTime> = published.to_vec();
    newest_first.sort_by(|a, b| b.cmp(a));
    newest_first.truncate(RECENT_POSTS_FOR_RHYTHM);

    let days_since_last = newest_first
        .first()
        .map(|latest| (now - *latest).whole_days().max(0));
    let mut gaps: Vec<i64> = newest_first
        .windows(2)
        .map(|pair| (pair[0] - pair[1]).whole_days())
        .collect();
    gaps.sort_unstable();
    let usual_gap_days = (!gaps.is_empty()).then(|| gaps[gaps.len() / 2]);
    Cadence {
        days_since_last,
        usual_gap_days,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::Duration;

    fn days_ago(now: OffsetDateTime, days: i64) -> OffsetDateTime {
        now - Duration::days(days)
    }

    #[test]
    fn cadence_is_the_median_gap_and_days_since_the_newest() {
        let now = OffsetDateTime::now_utc();
        let posts = [
            days_ago(now, 9),
            days_ago(now, 16),
            days_ago(now, 30),
            days_ago(now, 37),
        ];
        let result = cadence(&posts, now);
        assert_eq!(result.days_since_last, Some(9));
        assert_eq!(result.usual_gap_days, Some(7));
    }

    #[test]
    fn one_post_has_no_rhythm_yet() {
        let now = OffsetDateTime::now_utc();
        let result = cadence(&[days_ago(now, 3)], now);
        assert_eq!(result.days_since_last, Some(3));
        assert_eq!(result.usual_gap_days, None);
    }

    #[test]
    fn no_posts_has_neither() {
        let result = cadence(&[], OffsetDateTime::now_utc());
        assert_eq!(result.days_since_last, None);
    }

    #[test]
    fn idea_needs_a_title_and_lowercases_its_topic() {
        assert!(IdeaDraft::new("  ", None, None, "").is_err());
        let idea = IdeaDraft::new(" Epoch GC ", Some(" Rust "), None, "").unwrap();
        assert_eq!(idea.title, "Epoch GC");
        assert_eq!(idea.topic.as_deref(), Some("rust"));
    }
}
