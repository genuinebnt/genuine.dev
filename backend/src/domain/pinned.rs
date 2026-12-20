//! The live cards an owner can pin to the admin home (refresh board 28, M283): a number the site can count by itself,
//! how often it is counted, and when a stored reading is due again.

use time::{Duration, OffsetDateTime};

/// A question the site answers with a number. The catalogue is closed: a card is a count the site knows how to take,
/// not free text, so a pinned card can never read something it was not built to read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PinKind {
    BrokenLinks,
    DraftsIdle,
    ReadersWeek,
    Subscribers,
}

/// When a card is read again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refresh {
    /// Counted each time the page asks, so it is never older than the page.
    Live,
    /// Counted by the background worker whenever this much time has passed since the last count.
    Every(Duration),
}

/// How many days a draft must sit before "Drafts idle" counts it.
pub const IDLE_DRAFT_DAYS: i64 = 14;

impl PinKind {
    pub const ALL: [PinKind; 4] = [
        Self::BrokenLinks,
        Self::DraftsIdle,
        Self::ReadersWeek,
        Self::Subscribers,
    ];

    /// The name stored in `pinned_cards.kind` and sent over the wire.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::BrokenLinks => "broken_links",
            Self::DraftsIdle => "drafts_idle",
            Self::ReadersWeek => "readers_week",
            Self::Subscribers => "subscribers",
        }
    }

    pub fn parse(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|kind| kind.as_str() == name)
    }

    pub fn title(self) -> &'static str {
        match self {
            Self::BrokenLinks => "Broken links",
            Self::DraftsIdle => "Drafts idle 14 d",
            Self::ReadersWeek => "Readers this week",
            Self::Subscribers => "Subscribers",
        }
    }

    /// `bad`, `warn` or `good`: which colour the card's title takes.
    pub fn tone(self) -> &'static str {
        match self {
            Self::BrokenLinks => "bad",
            Self::DraftsIdle => "warn",
            Self::ReadersWeek | Self::Subscribers => "good",
        }
    }

    pub fn refresh(self) -> Refresh {
        match self {
            Self::BrokenLinks => Refresh::Every(Duration::hours(1)),
            Self::DraftsIdle => Refresh::Every(Duration::days(1)),
            Self::ReadersWeek | Self::Subscribers => Refresh::Live,
        }
    }
}

impl Refresh {
    /// Whether a card last counted at `last_run` (never, if `None`) should be counted now. A live card is never due,
    /// because nothing is stored for it.
    pub fn is_due(self, last_run: Option<OffsetDateTime>, now: OffsetDateTime) -> bool {
        match self {
            Self::Live => false,
            Self::Every(gap) => last_run.is_none_or(|ran| now - ran >= gap),
        }
    }

    /// "daily", "hourly" or "live": the grey line under a card.
    pub fn label(self) -> &'static str {
        match self {
            Self::Live => "live",
            Self::Every(gap) if gap >= Duration::days(1) => "daily",
            Self::Every(_) => "hourly",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_kind_is_found_again_by_its_stored_name() {
        for kind in PinKind::ALL {
            assert_eq!(PinKind::parse(kind.as_str()), Some(kind));
        }
        assert_eq!(PinKind::parse("revenue"), None);
    }

    #[test]
    fn a_timed_card_is_due_once_its_gap_has_passed_and_never_counted_is_due() {
        let now = OffsetDateTime::now_utc();
        let hourly = Refresh::Every(Duration::hours(1));
        assert!(hourly.is_due(None, now));
        assert!(!hourly.is_due(Some(now - Duration::minutes(59)), now));
        assert!(hourly.is_due(Some(now - Duration::minutes(60)), now));
    }

    #[test]
    fn a_live_card_is_never_due_because_nothing_is_stored_for_it() {
        let now = OffsetDateTime::now_utc();
        assert!(!Refresh::Live.is_due(None, now));
    }
}
