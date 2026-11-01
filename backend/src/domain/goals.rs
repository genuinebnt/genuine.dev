//! The owner's writing goal ("two posts a month") and how the record measures up to it.

use serde::{Deserialize, Serialize};
use time::{Date, Duration, Month, Weekday};

use super::DomainError;

/// Posts a month the owner aims for. Stored in `site_settings` under [`WritingGoal::SETTINGS_KEY`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct WritingGoal {
    pub posts_per_month: u8,
}

impl WritingGoal {
    pub const SETTINGS_KEY: &'static str = "writing_goal";
    const MAX: u8 = 31;

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.posts_per_month == 0 || self.posts_per_month > Self::MAX {
            return Err(DomainError::Validation(format!(
                "a goal of 1 to {} posts a month",
                Self::MAX
            )));
        }
        Ok(())
    }
}

impl Default for WritingGoal {
    fn default() -> Self {
        Self { posts_per_month: 2 }
    }
}

/// One week of the board's 26-week strip.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum WeekMark {
    /// At least one post went out.
    Published,
    /// Nothing went out, but a draft was worked on.
    Drafted,
    /// Nothing at all.
    Missed,
    /// The week still running, with nothing out yet.
    Current,
}

/// How many weeks the strip shows.
pub const WEEKS_SHOWN: usize = 26;

/// The weeks ending with the one holding `today`, oldest first. Weeks start on Monday.
pub fn weekly_marks(today: Date, published: &[Date], drafted: &[Date]) -> Vec<WeekMark> {
    let this_monday = monday_of(today);
    (0..WEEKS_SHOWN)
        .rev()
        .map(|weeks_back| {
            let start = this_monday - Duration::weeks(weeks_back as i64);
            let end = start + Duration::days(7);
            let within = |d: &&Date| **d >= start && **d < end;
            if published.iter().any(|d| within(&d)) {
                WeekMark::Published
            } else if drafted.iter().any(|d| within(&d)) {
                WeekMark::Drafted
            } else if weeks_back == 0 {
                WeekMark::Current
            } else {
                WeekMark::Missed
            }
        })
        .collect()
}

fn monday_of(day: Date) -> Date {
    day - Duration::days(i64::from(day.weekday().number_days_from_monday()))
}

/// Posts published in the month holding `today`.
pub fn published_this_month(today: Date, published: &[Date]) -> usize {
    published
        .iter()
        .filter(|d| d.year() == today.year() && d.month() == today.month())
        .count()
}

/// Months in a row that met the goal, counting back from the last finished month. The
/// running month joins the streak once it has met the goal, and never breaks it early.
pub fn streak_months(today: Date, goal: WritingGoal, published: &[Date]) -> u32 {
    let met = |year: i32, month: Month| {
        published
            .iter()
            .filter(|d| d.year() == year && d.month() == month)
            .count()
            >= usize::from(goal.posts_per_month)
    };
    let mut streak = u32::from(met(today.year(), today.month()));
    let (mut year, mut month) = previous_month(today.year(), today.month());
    while met(year, month) {
        streak += 1;
        (year, month) = previous_month(year, month);
    }
    streak
}

fn previous_month(year: i32, month: Month) -> (i32, Month) {
    match month {
        Month::January => (year - 1, Month::December),
        other => (year, other.previous()),
    }
}

/// The first day from `today` on (today included) that falls on `weekday`.
pub fn next_on(today: Date, weekday: Weekday) -> Date {
    let ahead =
        (7 + weekday.number_days_from_monday() - today.weekday().number_days_from_monday()) % 7;
    today + Duration::days(i64::from(ahead))
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::date;

    #[test]
    fn rejects_a_goal_of_zero_or_more_than_a_post_a_day() {
        assert!(WritingGoal { posts_per_month: 0 }.validate().is_err());
        assert!(
            WritingGoal {
                posts_per_month: 32
            }
            .validate()
            .is_err()
        );
        assert!(WritingGoal { posts_per_month: 2 }.validate().is_ok());
    }

    #[test]
    fn marks_each_week_by_what_happened_in_it_and_the_running_week_as_current() {
        let today = date!(2026 - 11 - 04); // a Wednesday
        let published = [date!(2026 - 10 - 27)];
        let drafted = [date!(2026 - 10 - 20), date!(2026 - 10 - 28)];
        let marks = weekly_marks(today, &published, &drafted);
        assert_eq!(marks.len(), WEEKS_SHOWN);
        assert_eq!(
            &marks[WEEKS_SHOWN - 4..],
            [
                WeekMark::Missed,
                WeekMark::Drafted,
                WeekMark::Published,
                WeekMark::Current
            ]
        );
    }

    #[test]
    fn a_post_this_week_marks_the_running_week_published() {
        let today = date!(2026 - 11 - 04);
        let marks = weekly_marks(today, &[date!(2026 - 11 - 02)], &[]);
        assert_eq!(marks.last(), Some(&WeekMark::Published));
    }

    #[test]
    fn the_streak_counts_finished_months_that_met_the_goal_and_skips_an_unfinished_one() {
        let goal = WritingGoal { posts_per_month: 2 };
        let published = [
            date!(2026 - 08 - 03),
            date!(2026 - 08 - 20),
            date!(2026 - 09 - 01),
            date!(2026 - 09 - 30),
            date!(2026 - 10 - 10),
            date!(2026 - 10 - 11),
            date!(2026 - 11 - 02),
        ];
        assert_eq!(streak_months(date!(2026 - 11 - 04), goal, &published), 3);
    }

    #[test]
    fn the_running_month_joins_the_streak_once_it_meets_the_goal() {
        let goal = WritingGoal { posts_per_month: 1 };
        let published = [date!(2025 - 12 - 15), date!(2026 - 01 - 02)];
        assert_eq!(streak_months(date!(2026 - 01 - 05), goal, &published), 2);
    }

    #[test]
    fn counts_only_this_months_posts() {
        let published = [date!(2026 - 10 - 31), date!(2026 - 11 - 01)];
        assert_eq!(published_this_month(date!(2026 - 11 - 04), &published), 1);
    }

    #[test]
    fn the_next_slot_is_today_when_today_is_the_day() {
        let wednesday = date!(2026 - 11 - 04);
        assert_eq!(next_on(wednesday, Weekday::Wednesday), wednesday);
        assert_eq!(next_on(wednesday, Weekday::Tuesday), date!(2026 - 11 - 10));
    }
}
