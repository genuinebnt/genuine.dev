//! Five-field cron rules in an IANA time zone (docs/AGENT-PLAN.md §45, "Scheduling semantics" 4).
//!
//! Minute, hour, day of month, month, day of week; each a list of `*`, numbers, ranges `a-b`, and steps `/n`. Months and
//! weekdays may be written as three-letter names. As in every cron, when both the day of month and the day of week are
//! restricted a day matches if either does.
//!
//! In a zone with daylight saving a time that does not exist (the clocks jump forward over it) runs at the first valid
//! moment after the jump, and a time that happens twice runs once, at its first occurrence.

use jiff::Timestamp;
use jiff::civil::{Date, Weekday};
use jiff::tz::{AmbiguousOffset, TimeZone};

/// A rule that could not be read.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum RuleError {
    /// The rule does not have five fields.
    #[error("a schedule has five fields: minute, hour, day of month, month, day of week")]
    FieldCount,
    /// One field could not be read.
    #[error("{field}: {why}")]
    Field {
        /// Which field.
        field: &'static str,
        /// What is wrong with it.
        why: String,
    },
    /// The zone is not in the time zone database.
    #[error("`{0}` is not a time zone name such as Asia/Kolkata")]
    Zone(String),
}

/// A parsed rule.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rule {
    minutes: u64,
    hours: u32,
    days: u32,
    months: u16,
    weekdays: u8,
    any_day: bool,
    any_weekday: bool,
}

const MONTH_NAMES: [&str; 12] = [
    "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
];
const WEEKDAY_NAMES: [&str; 7] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/// How far ahead [`Rule::next_after`] looks before it decides a rule never fires (a 29 February needs up to eight years).
const LOOK_AHEAD_DAYS: i32 = 366 * 8;

impl Rule {
    /// Reads `text`, such as `0 8 * * mon` (Mondays at 08:00).
    pub fn parse(text: &str) -> Result<Self, RuleError> {
        let fields: Vec<&str> = text.split_whitespace().collect();
        let [minute, hour, day, month, weekday] = fields[..] else {
            return Err(RuleError::FieldCount);
        };
        let weekdays = field("day of week", weekday, 0, 7, &WEEKDAY_NAMES, 0)?;
        // Seven is Sunday too.
        let weekdays = (weekdays | (weekdays >> 7)) & 0x7f;
        Ok(Self {
            minutes: field("minute", minute, 0, 59, &[], 0)?,
            hours: u32::try_from(field("hour", hour, 0, 23, &[], 0)?).unwrap_or(0),
            days: u32::try_from(field("day of month", day, 1, 31, &[], 0)?).unwrap_or(0),
            months: u16::try_from(field("month", month, 1, 12, &MONTH_NAMES, 1)?).unwrap_or(0),
            weekdays: u8::try_from(weekdays).unwrap_or(0),
            any_day: day == "*",
            any_weekday: weekday == "*",
        })
    }

    /// The first moment after `after` the rule fires in `zone`, or `None` when it never does (30 February).
    pub fn next_after(&self, zone: &TimeZone, after: Timestamp) -> Option<Timestamp> {
        let mut date = after.to_zoned_datetime(zone.clone()).date();
        for _ in 0..LOOK_AHEAD_DAYS {
            if self.matches_day(date)
                && let Some(found) = self.moments_on(zone, date, after).into_iter().min()
            {
                return Some(found);
            }
            date = date.tomorrow().ok()?;
        }
        None
    }

    /// The next `count` moments after `after`.
    pub fn next_n(&self, zone: &TimeZone, after: Timestamp, count: usize) -> Vec<Timestamp> {
        let mut found = Vec::with_capacity(count);
        let mut from = after;
        while found.len() < count {
            let Some(next) = self.next_after(zone, from) else {
                break;
            };
            found.push(next);
            from = next;
        }
        found
    }

    fn matches_day(&self, date: Date) -> bool {
        if self.months & (1 << date.month()) == 0 {
            return false;
        }
        let day = self.days & (1 << date.day()) != 0;
        let weekday = self.weekdays & (1 << weekday_number(date.weekday())) != 0;
        match (self.any_day, self.any_weekday) {
            (true, true) => true,
            (false, true) => day,
            (true, false) => weekday,
            (false, false) => day || weekday,
        }
    }

    fn moments_on(&self, zone: &TimeZone, date: Date, after: Timestamp) -> Vec<Timestamp> {
        let mut moments = Vec::new();
        for hour in (0..24).filter(|hour| self.hours & (1 << hour) != 0) {
            for minute in (0..60).filter(|minute| self.minutes & (1 << minute) != 0) {
                let Some(moment) = resolve(zone, date.at(hour, minute, 0, 0)) else {
                    continue;
                };
                if moment > after {
                    moments.push(moment);
                }
            }
        }
        moments
    }
}

/// The moment a local clock reading means. A reading the clocks skip over means the first moment after the skip; one the
/// clocks show twice means the first time.
fn resolve(zone: &TimeZone, local: jiff::civil::DateTime) -> Option<Timestamp> {
    let ambiguous = zone.to_ambiguous_timestamp(local);
    match ambiguous.offset() {
        AmbiguousOffset::Unambiguous { offset } | AmbiguousOffset::Fold { before: offset, .. } => {
            offset.to_timestamp(local).ok()
        }
        AmbiguousOffset::Gap { before, .. } => {
            let inside = before.to_timestamp(local).ok()?;
            // The jump happened at or before this reading's moment on the old clock, and is the last change in the zone up to
            // it. `preceding` leaves out its argument, so a reading at the very start of the gap (02:00 when the clocks jump
            // from 02:00 to 03:00) needs a second more, or it would find the jump before and fire a day late.
            let just_after = Timestamp::from_second(inside.as_second().saturating_add(1)).ok()?;
            zone.preceding(just_after)
                .next()
                .map(|change| change.timestamp())
                .or(Some(inside))
        }
    }
}

fn weekday_number(weekday: Weekday) -> u32 {
    u32::try_from(weekday.to_sunday_zero_offset()).unwrap_or(0)
}

/// Reads a time zone name from the bundled database.
pub fn zone(name: &str) -> Result<TimeZone, RuleError> {
    TimeZone::get(name).map_err(|_| RuleError::Zone(name.to_owned()))
}

/// The bits set for the values `text` names, between `low` and `high`.
fn field(
    name: &'static str,
    text: &str,
    low: u32,
    high: u32,
    names: &[&str],
    names_start_at: u32,
) -> Result<u64, RuleError> {
    let fail = |why: String| RuleError::Field { field: name, why };
    let value = |part: &str| -> Result<u32, RuleError> {
        let lower = part.to_ascii_lowercase();
        if let Some(index) = names.iter().position(|known| *known == lower) {
            return Ok(u32::try_from(index).unwrap_or(0) + names_start_at);
        }
        part.parse::<u32>()
            .map_err(|_| fail(format!("`{part}` is not a number")))
            .and_then(|number| {
                if (low..=high).contains(&number) {
                    Ok(number)
                } else {
                    Err(fail(format!("{number} is not from {low} to {high}")))
                }
            })
    };
    let mut bits = 0u64;
    for item in text.split(',') {
        let (range, step) = match item.split_once('/') {
            Some((range, step)) => {
                let step: u32 = step
                    .parse()
                    .ok()
                    .filter(|step| *step > 0)
                    .ok_or_else(|| fail(format!("`{step}` is not a step")))?;
                (range, step)
            }
            None => (item, 1),
        };
        let (from, to) = match range {
            "*" => (low, if name == "day of week" { 6 } else { high }),
            _ => match range.split_once('-') {
                Some((from, to)) => (value(from)?, value(to)?),
                // `5/15` means from 5 to the top, in steps.
                None if step > 1 => (value(range)?, high),
                None => {
                    let single = value(range)?;
                    (single, single)
                }
            },
        };
        if from > to {
            return Err(fail(format!("`{item}` runs backwards")));
        }
        let mut at = from;
        while at <= to {
            bits |= 1 << at;
            at += step;
        }
    }
    if bits == 0 {
        return Err(fail("names no value".to_owned()));
    }
    Ok(bits)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(text: &str) -> Timestamp {
        text.parse().expect("a timestamp")
    }

    fn next(rule: &str, zone_name: &str, after: &str) -> String {
        let zone = zone(zone_name).expect("zone");
        Rule::parse(rule)
            .expect("rule")
            .next_after(&zone, at(after))
            .map(|moment| {
                moment
                    .to_zoned_datetime(zone)
                    .strftime("%Y-%m-%d %H:%M %Z")
                    .to_string()
            })
            .unwrap_or_default()
    }

    #[test]
    fn mondays_at_eight_in_kolkata_are_the_five_next_mondays() {
        let zone = zone("Asia/Kolkata").expect("zone");
        let rule = Rule::parse("0 8 * * mon").expect("rule");

        let found = rule.next_n(&zone, at("2026-12-20T00:00:00Z"), 3);

        let shown: Vec<String> = found
            .iter()
            .map(|moment| {
                moment
                    .to_zoned_datetime(zone.clone())
                    .strftime("%a %d %b %H:%M")
                    .to_string()
            })
            .collect();
        assert_eq!(
            shown,
            ["Mon 21 Dec 08:00", "Mon 28 Dec 08:00", "Mon 04 Jan 08:00"]
        );
    }

    #[test]
    fn a_time_the_clocks_skip_runs_at_the_first_valid_moment_after_the_jump() {
        // New York, 8 March 2026: 02:00 jumps to 03:00, so 02:30 does not exist.
        assert_eq!(
            next("30 2 * * *", "America/New_York", "2026-03-08T00:00:00Z"),
            "2026-03-08 03:00 EDT"
        );
    }

    #[test]
    fn a_time_at_the_very_start_of_the_skipped_hour_runs_that_day_not_a_day_late() {
        // Auckland, 25 September 2022: 02:00 jumps to 03:00. A daily 02:00 rule used to skip the day entirely.
        let zone = zone("Pacific/Auckland").expect("zone");
        let rule = Rule::parse("0 2 * * *").expect("rule");

        let found = rule.next_n(&zone, at("2022-09-23T14:00:00Z"), 3);

        let shown: Vec<String> = found
            .iter()
            .map(|moment| {
                moment
                    .to_zoned_datetime(zone.clone())
                    .strftime("%Y-%m-%d %H:%M")
                    .to_string()
            })
            .collect();
        assert_eq!(
            shown,
            ["2022-09-25 03:00", "2022-09-26 02:00", "2022-09-27 02:00"]
        );
    }

    #[test]
    fn a_time_the_clocks_show_twice_runs_once_at_its_first_occurrence() {
        // New York, 1 November 2026: 01:30 happens in EDT and again in EST.
        let zone = zone("America/New_York").expect("zone");
        let rule = Rule::parse("30 1 * * *").expect("rule");

        let found = rule.next_n(&zone, at("2026-11-01T00:00:00Z"), 2);

        assert_eq!(
            found[0],
            at("2026-11-01T05:30:00Z"),
            "the first 01:30, in EDT"
        );
        assert_eq!(
            found[1],
            at("2026-11-02T06:30:00Z"),
            "the next day, not the repeat"
        );
    }

    #[test]
    fn a_zone_without_daylight_saving_keeps_its_hour_all_year() {
        assert_eq!(
            next("0 8 * * *", "Asia/Kolkata", "2026-06-01T00:00:00Z"),
            "2026-06-01 08:00 IST"
        );
    }

    #[test]
    fn a_restricted_day_of_month_and_weekday_match_either() {
        // The 1st or any Friday, at midnight UTC: from Wednesday 2026-12-30 the next is Thursday 1 January (the 1st).
        assert_eq!(
            next("0 0 1 * fri", "UTC", "2026-12-30T00:00:00Z"),
            "2027-01-01 00:00 UTC"
        );
        assert_eq!(
            next("0 0 1 * fri", "UTC", "2027-01-01T00:00:00Z"),
            "2027-01-08 00:00 UTC"
        );
    }

    #[test]
    fn steps_ranges_and_lists_are_read() {
        assert_eq!(
            next("*/15 9-10 * * 1-5", "UTC", "2026-12-21T09:20:00Z"),
            "2026-12-21 09:30 UTC"
        );
        assert_eq!(
            next("0 0 1,15 jan,jul *", "UTC", "2026-01-02T00:00:00Z"),
            "2026-01-15 00:00 UTC"
        );
    }

    #[test]
    fn a_leap_day_is_found_years_ahead_and_an_impossible_date_never() {
        assert_eq!(
            next("0 0 29 2 *", "UTC", "2026-12-21T00:00:00Z"),
            "2028-02-29 00:00 UTC"
        );
        assert_eq!(next("0 0 30 2 *", "UTC", "2026-12-21T00:00:00Z"), "");
    }

    #[test]
    fn seven_is_sunday_and_a_moment_at_the_start_is_not_after_it() {
        assert_eq!(
            next("0 12 * * 7", "UTC", "2026-12-20T12:00:00Z"),
            "2026-12-27 12:00 UTC"
        );
    }

    #[test]
    fn a_rule_that_cannot_be_read_says_which_field_and_why() {
        assert_eq!(Rule::parse("0 8 * *"), Err(RuleError::FieldCount));
        assert!(matches!(
            Rule::parse("61 8 * * *"),
            Err(RuleError::Field {
                field: "minute",
                ..
            })
        ));
        assert!(matches!(
            Rule::parse("0 8 * * funday"),
            Err(RuleError::Field {
                field: "day of week",
                ..
            })
        ));
        assert!(matches!(
            Rule::parse("0 8-3 * * *"),
            Err(RuleError::Field { field: "hour", .. })
        ));
        assert!(matches!(
            Rule::parse("*/0 8 * * *"),
            Err(RuleError::Field {
                field: "minute",
                ..
            })
        ));
        assert_eq!(
            zone("Mars/Olympus"),
            Err(RuleError::Zone("Mars/Olympus".into()))
        );
    }
}
