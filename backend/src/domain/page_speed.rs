//! How fast an opened page felt, and which part of the wait held it up (Analytics → Speed, docs/redesign/SpeedPage.html).
//!
//! A visit runs from the press, or from arriving, until the page is drawn and answers. Its time is split into parts that add up
//! to the whole, so the slow one can be named. Everything here is arithmetic over visits that were already read.

use serde::{Deserialize, Serialize};

/// What the time between a press and a page that can be used goes into, in the order it is shown.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Part {
    /// Finding the server and agreeing on encryption, before the first request.
    Connecting,
    /// On the way there and back, and downloading.
    Network,
    Server,
    Database,
    /// The page's own scripts.
    Code,
    Drawing,
}

impl Part {
    pub const ALL: [Part; 6] = [
        Part::Connecting,
        Part::Network,
        Part::Server,
        Part::Database,
        Part::Code,
        Part::Drawing,
    ];

    pub fn parse(key: &str) -> Option<Self> {
        serde_json::from_value(key.into()).ok()
    }
}

/// Milliseconds by [`Part`].
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct Parts {
    pub connecting: f32,
    pub network: f32,
    pub server: f32,
    pub database: f32,
    pub code: f32,
    pub drawing: f32,
}

/// Longer than anyone waits for a page: a visit that says so was left alone in a background tab, or is made up.
const LONGEST_VISIT_MS: f32 = 120_000.0;

impl Parts {
    pub fn get(&self, part: Part) -> f32 {
        match part {
            Part::Connecting => self.connecting,
            Part::Network => self.network,
            Part::Server => self.server,
            Part::Database => self.database,
            Part::Code => self.code,
            Part::Drawing => self.drawing,
        }
    }

    fn map(self, change: impl Fn(Part, f32) -> f32) -> Self {
        Self {
            connecting: change(Part::Connecting, self.connecting),
            network: change(Part::Network, self.network),
            server: change(Part::Server, self.server),
            database: change(Part::Database, self.database),
            code: change(Part::Code, self.code),
            drawing: change(Part::Drawing, self.drawing),
        }
    }

    pub fn total(&self) -> f32 {
        Part::ALL.iter().map(|part| self.get(*part)).sum()
    }

    /// What this site can do something about: everything but the way there and back.
    pub fn without_network(&self) -> f32 {
        self.total() - self.connecting - self.network
    }

    /// Whether these can be the parts of a real visit. They come from a stranger's browser.
    pub fn are_plausible(&self) -> bool {
        Part::ALL.iter().all(|part| self.get(*part) >= 0.0) && self.total() <= LONGEST_VISIT_MS
    }
}

/// How a visit felt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Felt {
    Fast,
    Fine,
    Slow,
}

/// Usable within this long feels fast: arriving is given more time than moving about on a site that is open.
const FAST_FIRST_MS: f32 = 1_500.0;
const FAST_NEXT_MS: f32 = 400.0;

impl Felt {
    pub fn of(first: bool, total_ms: f32) -> Self {
        let fast = if first { FAST_FIRST_MS } else { FAST_NEXT_MS };
        if total_ms <= fast {
            Felt::Fast
        } else if total_ms <= fast * 2.0 {
            Felt::Fine
        } else {
            Felt::Slow
        }
    }
}

/// The nearest-rank percentile, `share` from 0 to 1. `None` of nothing.
pub fn percentile(mut values: Vec<f32>, share: f32) -> Option<f32> {
    let last = values.len().checked_sub(1)?;
    let index = rank(last, share);
    let (_, value, _) = values.select_nth_unstable_by(index, f32::total_cmp);
    Some(*value)
}

fn rank(last: usize, share: f32) -> usize {
    (((last + 1) as f32 * share) as usize).min(last)
}

/// The parts of the visits around a percentile of the whole wait, scaled so they add up to it. The percentile of each part by
/// itself would not: the visit with the slowest network is seldom the one with the slowest server.
pub fn parts_at(visits: &[Parts], share: f32) -> Option<Parts> {
    let last = visits.len().checked_sub(1)?;
    let mut ordered: Vec<(f32, &Parts)> =
        visits.iter().map(|visit| (visit.total(), visit)).collect();
    ordered.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
    let index = rank(last, share);
    let either_side = (visits.len() / 50).max(1);
    let near = &ordered[index.saturating_sub(either_side)..=(index + either_side).min(last)];
    let sum: f32 = near.iter().map(|(total, _)| total).sum();
    if sum <= 0.0 {
        return Some(Parts::default());
    }
    let scale = ordered[index].0 / sum;
    Some(
        Parts::default()
            .map(|part, _| near.iter().map(|(_, visit)| visit.get(part)).sum::<f32>() * scale),
    )
}

/// What each part usually takes, for the two kinds of visit: arriving, and the next page.
#[derive(Debug, Clone, Copy, Default)]
pub struct Usual {
    first: Parts,
    next: Parts,
}

impl Usual {
    pub fn of<'a>(visits: impl Iterator<Item = (bool, &'a Parts)> + Clone) -> Self {
        let middle = |of_first: bool| {
            Parts::default().map(|part, _| {
                let values = visits
                    .clone()
                    .filter(|(first, _)| *first == of_first)
                    .map(|(_, parts)| parts.get(part))
                    .collect();
                percentile(values, 0.5).unwrap_or_default()
            })
        };
        Self {
            first: middle(true),
            next: middle(false),
        }
    }

    pub fn for_visit(&self, first: bool) -> &Parts {
        if first { &self.first } else { &self.next }
    }

    /// The part that took the most more than it usually does.
    pub fn held_up_by(&self, first: bool, parts: &Parts) -> Part {
        let usual = self.for_visit(first);
        let over = |part: &Part| parts.get(*part) - usual.get(*part);
        Part::ALL
            .into_iter()
            .max_by(|a, b| over(a).total_cmp(&over(b)))
            .unwrap_or(Part::Network)
    }
}

/// A page as the figures group it: every article is one row, not one each.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PageKind {
    /// Its address, `*` for what differs.
    pub key: &'static str,
    pub name: &'static str,
}

const OTHER_PAGES: PageKind = PageKind {
    key: "other",
    name: "Other pages",
};

/// A part that ends in `**` stands for any depth.
const PAGE_KINDS: [(&str, &str); 38] = [
    ("/", "Home"),
    ("/writing", "Articles"),
    ("/writing/*", "An article"),
    ("/series", "All series"),
    ("/series/**", "Series"),
    ("/topics", "Topics"),
    ("/topics/*", "A topic"),
    ("/wiki", "Wikis"),
    ("/wiki/**", "Wiki"),
    ("/til", "TIL"),
    ("/til/*", "A TIL note"),
    ("/graph", "Graph"),
    ("/discover", "Discover"),
    ("/glossary", "Glossary"),
    ("/guestbook", "Guestbook"),
    ("/changelog", "Changelog"),
    ("/follow", "Follow"),
    ("/status", "Status"),
    ("/admin", "Admin home"),
    ("/admin/posts", "Library"),
    ("/admin/edit/*", "Editor"),
    ("/admin/new", "New post"),
    ("/admin/health", "Site health"),
    ("/admin/analytics", "Readers"),
    ("/admin/analytics/server", "Server"),
    ("/admin/analytics/ai", "AI use"),
    ("/admin/analytics/speed", "Speed"),
    ("/admin/assistant", "Assistant"),
    ("/admin/assistant/*", "Assistant’s lists"),
    ("/admin/calendar", "Calendar"),
    ("/admin/images", "Images"),
    ("/admin/series", "Series list"),
    ("/admin/wiki", "Wiki list"),
    ("/admin/til", "TIL list"),
    ("/admin/glossary", "Glossary list"),
    ("/admin/guestbook", "Guestbook list"),
    ("/admin/settings", "Settings"),
    ("/admin/settings/*", "A settings page"),
];

impl PageKind {
    pub fn of(path: &str) -> Self {
        PAGE_KINDS
            .iter()
            .find(|(pattern, _)| matches(pattern, path))
            .map_or(OTHER_PAGES, |&(key, name)| Self { key, name })
    }

    pub fn by_key(key: &str) -> Option<Self> {
        PAGE_KINDS
            .iter()
            .map(|&(key, name)| Self { key, name })
            .chain([OTHER_PAGES])
            .find(|kind| kind.key == key)
    }
}

fn matches(pattern: &str, path: &str) -> bool {
    if let Some(root) = pattern.strip_suffix("**") {
        return path.len() > root.len() && path.starts_with(root);
    }
    match pattern.strip_suffix('*') {
        Some(root) => path
            .strip_prefix(root)
            .is_some_and(|rest| !rest.is_empty() && !rest.contains('/')),
        None => pattern == path,
    }
}

/// Whether a page's address may be kept: some hold a secret that lets whoever has it in.
pub fn may_keep_address(path: &str) -> bool {
    !["/r/", "/newsletter/"]
        .iter()
        .any(|secret| path.starts_with(secret))
}

/// The most steps one visit keeps.
const MOST_STEPS: usize = 24;

/// What went on during one step of a visit.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StepKind {
    Connecting,
    /// The page itself, on its way.
    Page,
    /// Its styles, scripts, fonts and pictures.
    Files,
    /// Something the open page asks the API for.
    Asked,
    Server,
    Database,
    Downloading,
    Code,
    Drawing,
}

/// One step of a visit: what, when it began and how long it took, in milliseconds from the start of the visit.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Step(pub StepKind, pub f32, pub f32);

/// Whether the steps a browser reports can be kept.
pub fn are_plausible_steps(steps: &[Step]) -> bool {
    steps.len() <= MOST_STEPS
        && steps.iter().all(|Step(_, start, took)| {
            *start >= 0.0 && *took >= 0.0 && start + took <= LONGEST_VISIT_MS
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn visit(network: f32, server: f32) -> Parts {
        Parts {
            network,
            server,
            ..Parts::default()
        }
    }

    #[test]
    fn arriving_may_take_longer_than_the_next_page() {
        assert_eq!(Felt::of(true, 1_400.0), Felt::Fast);
        assert_eq!(Felt::of(false, 1_400.0), Felt::Slow);
        assert_eq!(Felt::of(false, 800.0), Felt::Fine);
    }

    #[test]
    fn the_parts_at_a_percentile_add_up_to_it() {
        let visits: Vec<Parts> = (1..=100u8)
            .map(|n| visit(f32::from(n), 200.0 - f32::from(n) / 2.0))
            .collect();
        let whole = percentile(visits.iter().map(Parts::total).collect(), 0.95).unwrap();
        let parts = parts_at(&visits, 0.95).unwrap();
        assert!((parts.total() - whole).abs() < 0.01);
        assert!(parts.network > 90.0);
        assert_eq!(parts_at(&[], 0.5), None);
    }

    #[test]
    fn the_part_to_blame_is_the_one_past_its_own_usual_not_the_largest() {
        let usual_visits = [visit(150.0, 5.0), visit(160.0, 6.0), visit(140.0, 4.0)];
        let usual = Usual::of(usual_visits.iter().map(|parts| (false, parts)));
        assert_eq!(usual.held_up_by(false, &visit(155.0, 90.0)), Part::Server);
        assert_eq!(usual.held_up_by(false, &visit(400.0, 90.0)), Part::Network);
    }

    #[test]
    fn pages_are_grouped_by_what_they_are() {
        for (path, name) in [
            ("/", "Home"),
            ("/writing/raft", "An article"),
            ("/wiki/rust/ownership", "Wiki"),
            ("/series/queues/print", "Series"),
            ("/admin/settings/ai", "A settings page"),
            ("/writing/raft/more", "Other pages"),
        ] {
            assert_eq!(PageKind::of(path).name, name, "{path}");
        }
        assert_eq!(PageKind::by_key("/writing/*").unwrap().name, "An article");
    }

    #[test]
    fn an_address_that_lets_its_holder_in_is_not_kept() {
        assert!(!may_keep_address("/r/3f9c"));
        assert!(!may_keep_address("/newsletter/confirm/3f9c"));
        assert!(may_keep_address("/writing/raft"));
    }

    #[test]
    fn numbers_no_visit_can_have_are_refused() {
        assert!(visit(100.0, 5.0).are_plausible());
        for made_up in [
            visit(-1.0, 5.0),
            visit(f32::NAN, 5.0),
            visit(200_000.0, 0.0),
        ] {
            assert!(!made_up.are_plausible(), "{made_up:?}");
        }
        assert!(!are_plausible_steps(&[Step(StepKind::Page, 0.0, f32::NAN)]));
    }
}
