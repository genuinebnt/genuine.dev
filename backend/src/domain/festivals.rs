//! Which festivals the site dresses up for, and when (Settings → Festivals). The drawings are the
//! frontend's; the server only keeps the owner's switches and dates.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::DomainError;

/// A day of any year, written `MM-DD`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct MonthDay {
    month: u8,
    day: u8,
}

/// February has 29, so a season may begin or end on a leap day.
const DAYS_IN_MONTH: [u8; 12] = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

impl MonthDay {
    pub fn new(month: u8, day: u8) -> Result<Self, DomainError> {
        let days = usize::from(month)
            .checked_sub(1)
            .and_then(|index| DAYS_IN_MONTH.get(index));
        match days {
            Some(days) if (1..=*days).contains(&day) => Ok(Self { month, day }),
            _ => Err(DomainError::Validation(format!(
                "{month:02}-{day:02} is not a day of the year"
            ))),
        }
    }
}

impl TryFrom<String> for MonthDay {
    type Error = DomainError;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        let malformed =
            || DomainError::Validation(format!("{value:?} is not a day written as MM-DD"));
        let (month, day) = value.split_once('-').ok_or_else(malformed)?;
        if month.len() != 2 || day.len() != 2 {
            return Err(malformed());
        }
        Self::new(
            month.parse().map_err(|_| malformed())?,
            day.parse().map_err(|_| malformed())?,
        )
    }
}

impl From<MonthDay> for String {
    fn from(MonthDay { month, day }: MonthDay) -> Self {
        format!("{month:02}-{day:02}")
    }
}

/// A year of the calendar. It is the key of a JSON object, so it is written as text, and it is read as text
/// too: a request body goes through serde's own buffer, which does not turn a key into a number.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Year(u16);

impl TryFrom<String> for Year {
    type Error = DomainError;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        match value.parse() {
            Ok(year) if value.len() == 4 => Ok(Self(year)),
            _ => Err(DomainError::Validation(format!("{value:?} is not a year"))),
        }
    }
}

impl From<Year> for String {
    fn from(Year(year): Year) -> Self {
        format!("{year:04}")
    }
}

/// When one festival shows. Both days are part of it, and it may run over New Year.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Season {
    pub on: bool,
    pub from: MonthDay,
    pub to: MonthDay,
}

/// A festival that goes by a moon calendar. The page has its day for the years ahead; `days` keeps only
/// the years the owner corrected.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MovingSeason {
    pub on: bool,
    #[serde(default)]
    pub days: BTreeMap<Year, MonthDay>,
}

/// How much of Easter shows. Its days move every year, so only the length is kept: the page works
/// out the rest from Easter Sunday.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EasterLength {
    /// Good Friday to Easter Monday.
    Weekend,
    /// From Palm Sunday on.
    Week,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct EasterSeason {
    pub on: bool,
    pub lasts: EasterLength,
}

/// The meteor showers worth staying up for. Their nights are the page's to know.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MeteorShower {
    Quadrantids,
    Lyrids,
    EtaAquariids,
    Perseids,
    Orionids,
    Leonids,
    Geminids,
}

/// The night sky shows on the best nights of each shower picked here.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NightSkySeason {
    pub on: bool,
    pub showers: Vec<MeteorShower>,
}

/// One field for each festival the site has drawings for. A new one arrives with its own dates, switched on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Seasons {
    pub christmas: Season,
    pub new_year: Season,
    pub winter: Season,
    pub lunar_new_year: MovingSeason,
    pub valentine: Season,
    pub spring: Season,
    pub easter: EasterSeason,
    pub night_sky: NightSkySeason,
    pub autumn: Season,
    pub halloween: Season,
}

/// What the site wears while no holiday is on. A reader may pick another one for themselves.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Scenery {
    /// A hand-drawn map, inked in as the reader finishes posts.
    Quest,
    /// The view from a small spaceship.
    Space,
    /// A level of a run-and-jump game.
    Arcade,
    /// A city of neon in the rain; its signs come on as the reader finishes posts.
    Neon,
    /// Towers on islands in the clouds.
    Sky,
    /// Domes on the sea floor, among corals.
    Deep,
    /// A village of ninjas in the mountains.
    Ninja,
    /// A summer day at a station by the sea.
    Slice,
    /// A town inside a computer, whose houses are its parts.
    Tiny,
    /// A town that is one great clock, its people inside.
    Clockwork,
    /// A library without an end.
    Library,
    /// A city that plants have taken back.
    Overgrown,
    /// A city without an end, and another part of it on every page.
    Megacity,
    /// Winter, spring and autumn, each in its own days.
    #[default]
    Seasons,
    Plain,
    /// The worlds above follow each other by themselves, as often as `FestivalSettings::turns` says.
    Turns,
}

/// When the next world has its turn. The page works out whose it is, by the reader's own clock.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Pace {
    #[default]
    Day,
    Visit,
    Hour,
}

/// What the page calls a theme, one of its parts, one of its options or a value of one: a word like `fir_garland`. Which words mean
/// something is the page's to know, as it has the drawings; the server only takes nothing else for one.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct ThemeWord(String);

impl ThemeWord {
    const LONGEST: usize = 32;
}

impl TryFrom<String> for ThemeWord {
    type Error = DomainError;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        let is_word = (1..=Self::LONGEST).contains(&value.len())
            && value
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_');
        if is_word {
            Ok(Self(value))
        } else {
            Err(DomainError::Validation(format!(
                "{value:?} is not a name in a theme"
            )))
        }
    }
}

impl From<ThemeWord> for String {
    fn from(ThemeWord(word): ThemeWord) -> Self {
        word
    }
}

/// How an option of a theme is set: on or off, or one of a few.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum OptionValue {
    Switch(bool),
    Pick(ThemeWord),
}

/// What the owner set differently from how a theme comes.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct ThemeChoices {
    /// Which of the parts every theme has are on.
    pub parts: BTreeMap<ThemeWord, bool>,
    /// The options only this theme has.
    pub own: BTreeMap<ThemeWord, OptionValue>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct FestivalSettings {
    /// Whether the holidays and seasons below show at all. Scenery that lasts all year does not ask.
    pub on: bool,
    /// Whether the drawings move for a reader who has not chosen for themselves.
    pub animation: bool,
    pub between: Scenery,
    /// How often the worlds change where `between` is `turns`.
    pub turns: Pace,
    /// Whether readers may have other scenery than the site's, from the Appearance menu. Without it a pick they made earlier does not count.
    pub readers_choose: bool,
    pub seasons: Seasons,
    /// By theme, festivals and worlds alike. A theme that is not here is as it comes.
    pub themes: BTreeMap<ThemeWord, ThemeChoices>,
}

impl FestivalSettings {
    pub const SETTINGS_KEY: &'static str = "festivals";
}

const fn season(from: (u8, u8), to: (u8, u8)) -> Season {
    Season {
        on: true,
        from: MonthDay {
            month: from.0,
            day: from.1,
        },
        to: MonthDay {
            month: to.0,
            day: to.1,
        },
    }
}

impl Default for Seasons {
    fn default() -> Self {
        let moving = || MovingSeason {
            on: true,
            days: BTreeMap::new(),
        };
        Self {
            christmas: season((12, 1), (12, 26)),
            new_year: season((12, 27), (1, 3)),
            winter: season((1, 4), (2, 28)),
            lunar_new_year: moving(),
            valentine: season((2, 13), (2, 14)),
            spring: season((3, 20), (5, 31)),
            easter: EasterSeason {
                on: true,
                lasts: EasterLength::Weekend,
            },
            night_sky: NightSkySeason {
                on: true,
                showers: vec![
                    MeteorShower::Lyrids,
                    MeteorShower::Perseids,
                    MeteorShower::Leonids,
                    MeteorShower::Geminids,
                ],
            },
            autumn: season((9, 23), (11, 30)),
            halloween: season((10, 24), (10, 31)),
        }
    }
}

impl Default for FestivalSettings {
    fn default() -> Self {
        Self {
            on: true,
            animation: true,
            between: Scenery::default(),
            turns: Pace::default(),
            readers_choose: false,
            seasons: Seasons::default(),
            themes: BTreeMap::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_a_day_the_calendar_does_not_have() {
        for day in ["02-30", "13-01", "00-10", "12-00", "1-1", "12/01", ""] {
            assert!(MonthDay::try_from(day.to_owned()).is_err(), "{day}");
        }
        assert!(MonthDay::try_from("02-29".to_owned()).is_ok());
    }

    #[test]
    fn a_blob_saved_before_a_festival_existed_keeps_its_choices_and_gains_the_new_one() {
        let old = serde_json::json!({
            "on": true,
            "animation": false,
            "seasons": { "christmas": { "on": false, "from": "12-10", "to": "12-25" } }
        });
        let settings: FestivalSettings = serde_json::from_value(old).unwrap();
        assert!(!settings.animation);
        assert!(!settings.seasons.christmas.on);
        assert_eq!(settings.seasons.night_sky, Seasons::default().night_sky);
        assert_eq!(settings.between, Scenery::Seasons);
        assert_eq!(settings.turns, Pace::Day);
        assert!(!settings.readers_choose);
    }

    #[test]
    fn a_corrected_day_is_kept_by_its_year() {
        // As the save sends it: beside a note, which makes serde buffer the settings first.
        #[derive(Deserialize)]
        struct Body {
            #[serde(flatten)]
            settings: FestivalSettings,
        }
        let sent =
            r#"{ "seasons": { "lunar_new_year": { "on": true, "days": { "2027": "02-07" } } } }"#;
        let Body { settings } = serde_json::from_str(sent).unwrap();
        assert_eq!(
            settings.seasons.lunar_new_year.days[&Year(2027)],
            MonthDay { month: 2, day: 7 }
        );
        let stored = serde_json::to_value(&settings).unwrap();
        assert_eq!(stored["seasons"]["lunar_new_year"]["days"]["2027"], "02-07");
    }

    #[test]
    fn a_theme_keeps_only_what_the_owner_set_differently() {
        let sent = serde_json::json!({
            "themes": { "christmas": { "parts": { "beside": true }, "own": { "line": "garland", "lights": true } } }
        });
        let settings: FestivalSettings = serde_json::from_value(sent.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(&settings).unwrap()["themes"],
            sent["themes"]
        );
    }

    #[test]
    fn rejects_what_cannot_be_a_name_in_a_theme() {
        for word in ["", "Fir garland", "<b>", "a-b", &"x".repeat(33)] {
            assert!(ThemeWord::try_from(word.to_owned()).is_err(), "{word}");
        }
        assert!(ThemeWord::try_from("fir_garland".to_owned()).is_ok());
    }

    #[test]
    fn days_are_stored_as_the_page_reads_them() {
        let value = serde_json::to_value(FestivalSettings::default()).unwrap();
        assert_eq!(value["between"], "seasons");
        assert_eq!(value["seasons"]["new_year"]["to"], "01-03");
        assert_eq!(value["seasons"]["easter"]["lasts"], "weekend");
        assert_eq!(value["seasons"]["night_sky"]["showers"][0], "lyrids");
    }
}
