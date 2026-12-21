//! The private calendar feed (Calendar board 32, M331): an iCalendar (`.ics`) file of what the
//! owner has live, scheduled and due, which a phone calendar subscribes to. Reading it needs a
//! long token the owner can replace, so anyone holding the link can read it and nobody else.

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use time::format_description::FormatItem;
use time::macros::format_description;
use time::{Date, OffsetDateTime};
use uuid::Uuid;

use super::{Document, DueDate, Kind, Lifecycle, public_path};

/// Where the token is kept in `site_settings`.
pub const SETTINGS_KEY: &str = "calendar_feed";

/// The saved token, if the owner has opened the feed's panel at least once.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct CalendarFeedSettings {
    pub token: Option<String>,
}

impl CalendarFeedSettings {
    /// 64 hex digits from two random UUIDs: long enough that the link cannot be guessed.
    pub fn fresh_token() -> String {
        format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
    }

    /// Whether `presented` is the current token. Compares every byte so the answer's timing says nothing.
    pub fn accepts(&self, presented: &str) -> bool {
        let Some(token) = &self.token else {
            return false;
        };
        if token.len() != presented.len() {
            return false;
        }
        token
            .bytes()
            .zip(presented.bytes())
            .fold(0u8, |difference, (a, b)| difference | (a ^ b))
            == 0
    }
}

/// What the entry marks, shown in its title.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntryState {
    Published,
    Scheduled,
    Due,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EntryStart {
    /// An all-day entry (a draft's due date).
    Day(Date),
    At(OffsetDateTime),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CalendarEntry {
    pub uid: String,
    pub title: String,
    pub state: EntryState,
    pub start: EntryStart,
    /// Absolute address of the post once it is live.
    pub url: Option<String>,
}

/// Posts only (a page or wiki chapter has no publishing day): live ones at their publish time,
/// scheduled ones at their time, drafts on their due date.
pub fn entries(documents: &[Document], site_url: &str) -> Vec<CalendarEntry> {
    let mut found: Vec<CalendarEntry> = documents
        .iter()
        .filter(|document| document.kind == Kind::Post)
        .filter_map(|document| {
            let (state, start) = match document.lifecycle {
                Lifecycle::Published { at } => (EntryState::Published, EntryStart::At(at)),
                Lifecycle::Scheduled { at } => (EntryState::Scheduled, EntryStart::At(at)),
                Lifecycle::Draft => (
                    EntryState::Due,
                    EntryStart::Day(due_day(&document.metadata)?),
                ),
            };
            let url = (state == EntryState::Published)
                .then(|| public_path(document.kind, &document.slug, &document.metadata))
                .flatten()
                .map(|path| format!("{}{path}", site_url.trim_end_matches('/')));
            Some(CalendarEntry {
                uid: format!("{}@genuine.dev", document.id),
                title: document.title.clone(),
                state,
                start,
                url,
            })
        })
        .collect();
    found.sort_by(|a, b| a.uid.cmp(&b.uid));
    found
}

fn due_day(metadata: &JsonValue) -> Option<Date> {
    let text = metadata.get(DueDate::METADATA_KEY)?.as_str()?;
    Date::parse(text, &time::format_description::well_known::Iso8601::DATE).ok()
}

const STAMP: &[FormatItem<'static>] =
    format_description!("[year][month][day]T[hour][minute][second]Z");
const DAY: &[FormatItem<'static>] = format_description!("[year][month][day]");

/// The file's text. Lines end in CRLF and are folded at 75 bytes, as RFC 5545 asks.
pub fn render(entries: &[CalendarEntry], now: OffsetDateTime) -> String {
    let stamp = format_utc(now);
    let mut lines = vec![
        "BEGIN:VCALENDAR".to_owned(),
        "VERSION:2.0".to_owned(),
        "PRODID:-//genuine.dev//Publishing calendar//EN".to_owned(),
        "CALSCALE:GREGORIAN".to_owned(),
        "X-WR-CALNAME:Publishing calendar".to_owned(),
    ];
    for entry in entries {
        lines.push("BEGIN:VEVENT".to_owned());
        lines.push(format!("UID:{}", entry.uid));
        lines.push(format!("DTSTAMP:{stamp}"));
        match &entry.start {
            EntryStart::Day(day) => {
                lines.push(format!(
                    "DTSTART;VALUE=DATE:{}",
                    day.format(DAY).unwrap_or_default()
                ));
            }
            EntryStart::At(at) => {
                lines.push(format!("DTSTART:{}", format_utc(*at)));
                lines.push(format!(
                    "DTEND:{}",
                    format_utc(*at + time::Duration::minutes(30))
                ));
            }
        }
        let label = match entry.state {
            EntryState::Published => "Published",
            EntryState::Scheduled => "Scheduled",
            EntryState::Due => "Draft due",
        };
        lines.push(format!(
            "SUMMARY:{}",
            escape_text(&format!("{label}: {}", entry.title))
        ));
        if let Some(url) = &entry.url {
            lines.push(format!("URL:{url}"));
        }
        lines.push("END:VEVENT".to_owned());
    }
    lines.push("END:VCALENDAR".to_owned());
    lines.iter().map(|line| fold(line)).collect()
}

fn format_utc(at: OffsetDateTime) -> String {
    at.to_offset(time::UtcOffset::UTC)
        .format(STAMP)
        .unwrap_or_default()
}

/// Commas, semicolons, backslashes and line breaks are written escaped in a text value.
fn escape_text(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    for character in text.chars() {
        match character {
            '\\' => escaped.push_str("\\\\"),
            ';' => escaped.push_str("\\;"),
            ',' => escaped.push_str("\\,"),
            '\n' => escaped.push_str("\\n"),
            '\r' => {}
            other => escaped.push(other),
        }
    }
    escaped
}

/// One content line ending in CRLF, continued on following lines that start with a space once it passes 75 bytes
/// (never splitting a character).
fn fold(line: &str) -> String {
    let mut folded = String::new();
    let mut width = 0;
    for character in line.chars() {
        let size = character.len_utf8();
        if width + size > 75 {
            folded.push_str("\r\n ");
            width = 1;
        }
        folded.push(character);
        width += size;
    }
    folded.push_str("\r\n");
    folded
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    fn document(kind: Kind, lifecycle: Lifecycle, metadata: serde_json::Value) -> Document {
        Document {
            id: Uuid::now_v7(),
            slug: "post".to_owned(),
            kind,
            title: "Post".to_owned(),
            summary: None,
            body_markdown: String::new(),
            body_html: String::new(),
            reading_min: 1,
            lifecycle,
            cover_image: None,
            series: None,
            metadata,
            updated_at: datetime!(2026-12-01 00:00 UTC),
        }
    }

    #[test]
    fn drafts_without_a_due_date_and_pages_are_left_out_and_a_live_post_links_to_the_site() {
        let live = Lifecycle::Published {
            at: datetime!(2026-12-03 09:00 UTC),
        };
        let found = entries(
            &[
                document(Kind::Post, Lifecycle::Draft, serde_json::json!({})),
                document(
                    Kind::Post,
                    Lifecycle::Draft,
                    serde_json::json!({"due": "2026-12-29"}),
                ),
                document(Kind::Page, live, serde_json::json!({})),
                document(Kind::Post, live, serde_json::json!({})),
            ],
            "https://blog.example/",
        );
        assert_eq!(found.len(), 2);
        let published = found
            .iter()
            .find(|e| e.state == EntryState::Published)
            .unwrap();
        assert!(
            published
                .url
                .as_deref()
                .unwrap()
                .starts_with("https://blog.example/")
        );
        assert!(
            found
                .iter()
                .any(|e| e.state == EntryState::Due && e.url.is_none())
        );
    }

    fn entry(title: &str, state: EntryState, start: EntryStart) -> CalendarEntry {
        CalendarEntry {
            uid: "id1@genuine.dev".into(),
            title: title.into(),
            state,
            start,
            url: None,
        }
    }

    #[test]
    fn only_the_current_token_is_accepted() {
        let settings = CalendarFeedSettings {
            token: Some("abc123".into()),
        };
        assert!(settings.accepts("abc123"));
        assert!(!settings.accepts("abc124"));
        assert!(!settings.accepts("abc12"));
        assert!(!CalendarFeedSettings::default().accepts(""));
    }

    #[test]
    fn a_fresh_token_is_long_and_never_repeats() {
        let first = CalendarFeedSettings::fresh_token();
        assert_eq!(first.len(), 64);
        assert_ne!(first, CalendarFeedSettings::fresh_token());
    }

    #[test]
    fn a_scheduled_post_is_an_event_at_its_time_in_utc() {
        let text = render(
            &[entry(
                "Memory ordering",
                EntryState::Scheduled,
                EntryStart::At(datetime!(2026-12-22 09:00 +01:00)),
            )],
            datetime!(2026-12-21 12:00 UTC),
        );
        assert!(text.contains("DTSTART:20261222T080000Z\r\n"));
        assert!(text.contains("SUMMARY:Scheduled: Memory ordering\r\n"));
        assert!(text.starts_with("BEGIN:VCALENDAR\r\n") && text.ends_with("END:VCALENDAR\r\n"));
    }

    #[test]
    fn a_due_draft_is_an_all_day_event() {
        let text = render(
            &[entry(
                "PACELC",
                EntryState::Due,
                EntryStart::Day(time::macros::date!(2026 - 12 - 29)),
            )],
            datetime!(2026-12-21 12:00 UTC),
        );
        assert!(text.contains("DTSTART;VALUE=DATE:20261229\r\n"));
        assert!(!text.contains("DTEND"));
    }

    #[test]
    fn a_title_with_separators_is_escaped_and_a_long_line_is_folded() {
        let long = "a, b; c".repeat(20);
        let text = render(
            &[entry(
                &long,
                EntryState::Published,
                EntryStart::At(datetime!(2026-12-03 09:00 UTC)),
            )],
            datetime!(2026-12-21 12:00 UTC),
        );
        assert!(text.contains("a\\, b\\; c"));
        assert!(text.split("\r\n").all(|line| line.len() <= 75));
    }
}
