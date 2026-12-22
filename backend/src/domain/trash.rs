//! What the Trash keeps, for how long, and how it says what comes back.

use time::{Duration, OffsetDateTime};

/// Days a deleted thing can be put back before it is erased.
pub const KEEP_DAYS: i64 = 30;

/// Whole days left before something deleted at `deleted_at` is erased; the last day counts as one.
pub fn days_left(deleted_at: OffsetDateTime, now: OffsetDateTime) -> i64 {
    let left = deleted_at + Duration::days(KEEP_DAYS) - now;
    let started_day = i64::from(left > Duration::days(left.whole_days()));
    (left.whole_days() + started_day).clamp(0, KEEP_DAYS)
}

/// "14 versions, 3 comments, 1 review link"; empty when nothing comes back with it.
pub fn in_words(counts: &[(i64, &str)]) -> String {
    counts
        .iter()
        .filter(|(count, _)| *count > 0)
        .map(|(count, one)| match (count, one.strip_suffix('y')) {
            (1, _) => format!("1 {one}"),
            (_, Some(stem)) => format!("{count} {stem}ies"),
            (_, None) => format!("{count} {one}s"),
        })
        .collect::<Vec<_>>()
        .join(", ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    #[test]
    fn a_deleted_thing_has_its_whole_month_and_then_none() {
        let now = datetime!(2026-12-22 12:00 UTC);
        assert_eq!(days_left(now, now), 30);
        assert_eq!(days_left(now - Duration::hours(47), now), 29);
        assert_eq!(days_left(now - Duration::hours(30 * 24 - 1), now), 1);
        assert_eq!(days_left(now - Duration::days(31), now), 0);
    }

    #[test]
    fn what_comes_back_is_counted_in_words_and_zeros_are_left_out() {
        assert_eq!(
            in_words(&[(14, "version"), (1, "review link"), (0, "comment")]),
            "14 versions, 1 review link"
        );
        assert_eq!(in_words(&[(2, "reply")]), "2 replies");
        assert_eq!(in_words(&[(0, "version")]), "");
    }
}
