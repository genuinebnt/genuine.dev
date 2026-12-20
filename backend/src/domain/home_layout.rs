//! Which sections the Home page shows, in what order, and how the Latest list is drawn
//! (Settings → Home, docs/redesign board 29, M289). Keys are a closed set, so a section
//! the page does not have cannot be saved.

use serde::{Deserialize, Serialize};

use super::DomainError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum HomeSectionKey {
    /// The intro, the featured story and the continue strip. Always shown.
    Hero,
    Latest,
    MostRead,
    Series,
    Topics,
    /// The year at a glance.
    Month,
}

impl HomeSectionKey {
    const ALL: [HomeSectionKey; 6] = [
        Self::Hero,
        Self::Latest,
        Self::MostRead,
        Self::Series,
        Self::Topics,
        Self::Month,
    ];
}

/// How a list draws its cards before a reader picks list or cards for themselves.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CardStyle {
    Cover,
    List,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct HomeSection {
    pub key: HomeSectionKey,
    pub on: bool,
    /// Only Latest has a choice of style; every other section leaves it out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub style: Option<CardStyle>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HomeLayout {
    pub sections: Vec<HomeSection>,
}

impl HomeLayout {
    pub const SETTINGS_KEY: &'static str = "home_layout";

    /// Each section once, in an order that keeps the hero first, so no saved layout can leave Home empty.
    pub fn validate(&self) -> Result<(), DomainError> {
        let mut seen = std::collections::HashSet::new();
        for section in &self.sections {
            if !seen.insert(section.key) {
                return Err(DomainError::Validation(format!(
                    "{:?} appears twice",
                    section.key
                )));
            }
            if section.style.is_some() && section.key != HomeSectionKey::Latest {
                return Err(DomainError::Validation(
                    "only Latest has a card style".to_owned(),
                ));
            }
        }
        if seen.len() != HomeSectionKey::ALL.len() {
            return Err(DomainError::Validation(
                "every section must be listed, shown or hidden".to_owned(),
            ));
        }
        match self.sections.first() {
            Some(first) if first.key == HomeSectionKey::Hero && first.on => Ok(()),
            _ => Err(DomainError::Validation(
                "the intro and featured story stay first and shown".to_owned(),
            )),
        }
    }
}

impl Default for HomeLayout {
    /// The order the page had before it could be changed.
    fn default() -> Self {
        let section = |key, style| HomeSection {
            key,
            on: true,
            style,
        };
        Self {
            sections: vec![
                section(HomeSectionKey::Hero, None),
                section(HomeSectionKey::Latest, Some(CardStyle::Cover)),
                section(HomeSectionKey::MostRead, None),
                section(HomeSectionKey::Series, None),
                section(HomeSectionKey::Topics, None),
                section(HomeSectionKey::Month, None),
            ],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_page_as_it_was_is_valid() {
        assert!(HomeLayout::default().validate().is_ok());
    }

    #[test]
    fn sections_may_be_reordered_and_hidden_below_the_hero() {
        let mut layout = HomeLayout::default();
        layout.sections.swap(1, 4);
        layout.sections[2].on = false;
        assert!(layout.validate().is_ok());
    }

    #[test]
    fn refuses_a_layout_that_hides_or_moves_the_hero() {
        let mut hidden = HomeLayout::default();
        hidden.sections[0].on = false;
        assert!(hidden.validate().is_err());
        let mut moved = HomeLayout::default();
        moved.sections.swap(0, 1);
        assert!(moved.validate().is_err());
    }

    #[test]
    fn refuses_a_section_listed_twice_or_left_out() {
        let mut twice = HomeLayout::default();
        twice.sections[5] = twice.sections[4];
        assert!(twice.validate().is_err());
        let mut short = HomeLayout::default();
        short.sections.pop();
        assert!(short.validate().is_err());
    }

    #[test]
    fn refuses_a_card_style_on_a_section_that_has_none() {
        let mut layout = HomeLayout::default();
        layout.sections[3].style = Some(CardStyle::List);
        assert!(layout.validate().is_err());
    }
}
