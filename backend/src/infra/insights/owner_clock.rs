//! The owner's clock: the zone every time in an insight is worked out in, and how it is written, so a card agrees with
//! the screen it sits on. The zone is the one saved in Settings → Time and dates; with none saved, the owner's screens use
//! the browser's, so the browser names it with each request and the hourly run reuses the last name it gave.

use std::collections::BTreeMap;

use jiff::Timestamp;
use jiff::tz::TimeZone;
use sqlx::PgPool;
use time::{Date, Month, OffsetDateTime};

use super::analytics::day_label;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::HourlyViews;
use crate::domain::time_settings::{Clock, DateStyle, TimeSettings};
use crate::error::AppError;
use crate::infra::repo::PgSiteSettingsRepository;

const BROWSER_ZONE_KEY: &str = "insight_browser_zone";
/// The clock the stored findings were last written with, so a changed one rewrites them without waiting an hour.
const WRITTEN_WITH_KEY: &str = "insight_written_with";

/// A moment as it reads on the owner's wall.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Wall {
    pub date: Date,
    pub hour: u8,
    pub minute: u8,
}

impl Wall {
    /// ISO weekday, 1 = Monday.
    pub fn weekday(&self) -> u8 {
        self.date.weekday().number_from_monday()
    }
}

#[derive(Debug, Clone)]
pub struct OwnerClock {
    zone: TimeZone,
    /// The IANA name; `None` while neither the settings nor a browser has given one, when times are UTC and say so.
    name: Option<String>,
    clock: Clock,
    dates: DateStyle,
}

impl Default for OwnerClock {
    fn default() -> Self {
        Self::new(&TimeSettings::default(), None)
    }
}

impl OwnerClock {
    pub fn new(settings: &TimeSettings, browser_zone: Option<&str>) -> Self {
        let known = [Some(settings.time_zone.as_str()), browser_zone]
            .into_iter()
            .flatten()
            .filter(|name| !name.is_empty())
            .find_map(|name| Some((TimeZone::get(name).ok()?, name.to_owned())));
        let (zone, name) = match known {
            Some((zone, name)) => (zone, Some(name)),
            None => (TimeZone::UTC, None),
        };
        Self {
            zone,
            name,
            clock: settings.clock,
            dates: settings.date_style,
        }
    }

    /// The zone's name for a sentence that has to say which clock it means.
    pub fn zone_name(&self) -> &str {
        self.name.as_deref().unwrap_or("UTC")
    }

    pub fn wall(&self, at: OffsetDateTime) -> Wall {
        // Every instant the site holds is well inside jiff's range; the fallback is the range's own start.
        let local = Timestamp::from_second(at.unix_timestamp())
            .unwrap_or(Timestamp::UNIX_EPOCH)
            .to_zoned_datetime(self.zone.clone());
        let date = Month::try_from(local.month() as u8)
            .ok()
            .and_then(|month| {
                Date::from_calendar_date(i32::from(local.year()), month, local.day() as u8).ok()
            })
            .unwrap_or(at.date());
        Wall {
            date,
            hour: local.hour() as u8,
            minute: local.minute() as u8,
        }
    }

    /// The day it is for the owner: `2026-12-23`.
    pub fn date(&self, now: OffsetDateTime) -> Date {
        self.wall(now).date
    }

    /// The day it is for the owner, for a model that has to work out "next Friday": `Today is Wednesday, 2026-12-23
    /// (Europe/Berlin).`
    pub fn today(&self, now: OffsetDateTime) -> String {
        let date = self.wall(now).date;
        format!(
            "Today is {}, {date} ({}).",
            date.weekday(),
            self.zone_name()
        )
    }

    fn time(&self, hour: u8, minute: u8) -> String {
        match self.clock {
            Clock::TwentyFour => format!("{hour:02}:{minute:02}"),
            Clock::Twelve => format!(
                "{}:{minute:02} {}",
                if hour.is_multiple_of(12) {
                    12
                } else {
                    hour % 12
                },
                if hour < 12 { "AM" } else { "PM" }
            ),
        }
    }

    fn unnamed_suffix(&self) -> &'static str {
        if self.name.is_some() { "" } else { " UTC" }
    }

    /// A wall-clock hour: `17:00`, or `5:00 PM`.
    pub fn hour(&self, hour: u8) -> String {
        format!("{}{}", self.time(hour, 0), self.unnamed_suffix())
    }

    /// A moment of today or the next hours, by its time alone: `17:05`.
    pub fn time_of(&self, at: OffsetDateTime) -> String {
        let wall = self.wall(at);
        // To five minutes: a forecast to the minute promises what it cannot keep.
        format!(
            "{}{}",
            self.time(wall.hour, wall.minute / 5 * 5),
            self.unnamed_suffix()
        )
    }

    /// A day: `Thu 24 Dec`.
    pub fn day_of(&self, date: Date) -> String {
        match self.dates {
            DateStyle::DayMonth => day_label(date),
            DateStyle::Iso => format!("{} {date}", &date.weekday().to_string()[..3]),
        }
    }

    /// A moment: `Thu 24 Dec, 17:00`.
    pub fn when(&self, at: OffsetDateTime) -> String {
        let wall = self.wall(at);
        format!(
            "{}, {}{}",
            self.day_of(wall.date),
            self.time(wall.hour, wall.minute),
            self.unnamed_suffix()
        )
    }

    /// The first moment at or after `from` that is `hour` o'clock on the owner's `weekday` (1 = Monday).
    pub fn next_on(&self, from: OffsetDateTime, weekday: u8, hour: u8) -> OffsetDateTime {
        let mut date = self.wall(from).date;
        // Eight days: the same weekday a week on, when today's hour has passed.
        for _ in 0..8 {
            if date.weekday().number_from_monday() == weekday
                && let Some(at) = self.instant(date, hour)
                && at >= from
            {
                return at;
            }
            date = date.next_day().unwrap_or(date);
        }
        from
    }

    /// The instant of `hour` o'clock on `date`; a skipped hour moves forward, a repeated one is its first.
    fn instant(&self, date: Date, hour: u8) -> Option<OffsetDateTime> {
        let civil = jiff::civil::date(
            i16::try_from(date.year()).ok()?,
            u8::from(date.month()) as i8,
            date.day() as i8,
        )
        .at(hour as i8, 0, 0, 0);
        let second = self
            .zone
            .to_zoned_datetime(civil)
            .ok()?
            .timestamp()
            .as_second();
        OffsetDateTime::from_unix_timestamp(second).ok()
    }

    /// Views counted per instant, summed by the owner's weekday and hour. The rows are quarter hours, which every zone's
    /// offset is a multiple of.
    pub fn hourly(&self, rows: &[(OffsetDateTime, i64)]) -> Vec<HourlyViews> {
        let mut sums: BTreeMap<(u8, u8), i64> = BTreeMap::new();
        for (at, views) in rows {
            let wall = self.wall(*at);
            *sums.entry((wall.weekday(), wall.hour)).or_default() += views;
        }
        sums.into_iter()
            .map(|((weekday, hour), views)| HourlyViews {
                weekday,
                hour,
                views,
            })
            .collect()
    }

    /// What changes the wording of a stored finding.
    fn signature(&self) -> String {
        format!("{}|{:?}|{:?}", self.zone_name(), self.clock, self.dates)
    }
}

async fn store(pool: &PgPool, key: &str, value: &str) -> Result<(), AppError> {
    PgSiteSettingsRepository::new(pool.clone())
        .put(key, &value.into())
        .await
}

pub async fn load(pool: &PgPool) -> Result<OwnerClock, AppError> {
    Ok(KeptClock::read(pool).await?.clock())
}

/// Everything stored about the owner's clock. Read in one question, because every list of insights starts with it.
#[derive(Debug, Default)]
pub struct KeptClock {
    settings: TimeSettings,
    browser_zone: Option<String>,
    written_with: Option<String>,
}

impl KeptClock {
    pub async fn read(pool: &PgPool) -> Result<Self, AppError> {
        let rows: Vec<(String, serde_json::Value)> =
            sqlx::query_as("select key, value from site_settings where key = any($1)")
                .bind([
                    TimeSettings::SETTINGS_KEY,
                    BROWSER_ZONE_KEY,
                    WRITTEN_WITH_KEY,
                ])
                .fetch_all(pool)
                .await?;
        let mut kept = Self::default();
        for (key, value) in rows {
            match key.as_str() {
                BROWSER_ZONE_KEY => kept.browser_zone = serde_json::from_value(value).ok(),
                WRITTEN_WITH_KEY => kept.written_with = serde_json::from_value(value).ok(),
                _ => kept.settings = serde_json::from_value(value).unwrap_or_default(),
            }
        }
        Ok(kept)
    }

    pub fn clock(&self) -> OwnerClock {
        OwnerClock::new(&self.settings, self.browser_zone.as_deref())
    }

    /// The browser's zone, when it is what times are written in; `None` while Settings names a zone.
    pub fn browser_zone_in_use(&self) -> Option<&str> {
        self.settings
            .time_zone
            .is_empty()
            .then_some(self.browser_zone.as_deref())
            .flatten()
    }

    /// Keeps the zone the owner's browser reports; a name that is not a zone is ignored.
    pub async fn hear_browser(&mut self, pool: &PgPool, zone: &str) -> Result<(), AppError> {
        if self.browser_zone.as_deref() == Some(zone) || TimeZone::get(zone).is_err() {
            return Ok(());
        }
        store(pool, BROWSER_ZONE_KEY, zone).await?;
        self.browser_zone = Some(zone.to_owned());
        Ok(())
    }

    /// Whether the stored findings were written with another clock than the owner's now.
    pub fn is_outdated(&self) -> bool {
        self.written_with
            .as_ref()
            .is_some_and(|written| *written != self.clock().signature())
    }
}

/// Keeps which clock the stored findings are written with.
pub async fn record_written(pool: &PgPool, clock: &OwnerClock) -> Result<(), AppError> {
    let signature = clock.signature();
    if KeptClock::read(pool).await?.written_with.as_deref() == Some(signature.as_str()) {
        return Ok(());
    }
    store(pool, WRITTEN_WITH_KEY, &signature).await
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;

    fn saved(zone: &str) -> TimeSettings {
        TimeSettings {
            time_zone: zone.to_owned(),
            ..TimeSettings::default()
        }
    }

    #[test]
    fn today_is_the_day_on_the_owners_wall_not_utcs() {
        let late = datetime!(2026-12-23 23:30 UTC);
        assert_eq!(
            OwnerClock::new(&saved("Europe/Berlin"), None).today(late),
            "Today is Thursday, 2026-12-24 (Europe/Berlin)."
        );
    }

    #[test]
    fn the_saved_zone_wins_over_the_browsers_and_utc_says_so() {
        let at = datetime!(2026-12-24 17:00 UTC);
        let berlin = OwnerClock::new(&saved("Europe/Berlin"), Some("Asia/Kolkata"));
        assert_eq!(berlin.when(at), "Thu 24 Dec, 18:00");
        let browser = OwnerClock::new(&saved(""), Some("Asia/Kolkata"));
        assert_eq!(browser.when(at), "Thu 24 Dec, 22:30");
        assert_eq!(OwnerClock::default().when(at), "Thu 24 Dec, 17:00 UTC");
    }

    #[test]
    fn the_owners_day_and_clock_styles_are_used() {
        let settings = TimeSettings {
            clock: Clock::Twelve,
            date_style: DateStyle::Iso,
            ..saved("Asia/Tokyo")
        };
        // Past midnight there, so the day moves on too.
        assert_eq!(
            OwnerClock::new(&settings, None).when(datetime!(2026-12-24 17:00 UTC)),
            "Fri 2026-12-25, 2:00 AM"
        );
    }

    #[test]
    fn the_next_slot_is_the_owners_weekday_and_hour() {
        let kolkata = OwnerClock::new(&saved("Asia/Kolkata"), None);
        // Monday 10:00 UTC is Monday 15:30 there; Tuesday 09:00 there is 03:30 UTC.
        assert_eq!(
            kolkata.next_on(datetime!(2026-12-21 10:00 UTC), 2, 9),
            datetime!(2026-12-22 03:30 UTC)
        );
        // Monday's 09:00 has passed, so it is next week's.
        assert_eq!(
            kolkata.next_on(datetime!(2026-12-21 10:00 UTC), 1, 9),
            datetime!(2026-12-28 03:30 UTC)
        );
    }

    #[test]
    fn views_are_summed_by_the_owners_hour() {
        let kolkata = OwnerClock::new(&saved("Asia/Kolkata"), None);
        // 16:45 and 17:15 UTC are 22:15 and 22:45 there: one hour, though two UTC hours.
        let hours = kolkata.hourly(&[
            (datetime!(2026-12-24 16:45 UTC), 3),
            (datetime!(2026-12-24 17:15 UTC), 4),
        ]);
        assert_eq!(
            hours,
            vec![HourlyViews {
                weekday: 4,
                hour: 22,
                views: 7
            }]
        );
    }
}
