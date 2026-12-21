//! Keeping the screenshot reviewer's findings across runs (docs/redesign AgentScreens, docs/AGENT-PLAN.md §55).
//!
//! A run reports findings grouped by root cause, each listing the cells (screen · theme · width) it showed on. What a run did
//! not report is only "fixed" if that run looked at every cell the finding was last seen on; a run of two screens says nothing
//! about the rest. A finding the owner marked "not a bug" stays marked when it is seen again.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

/// Where a finding stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    /// Seen and not dealt with.
    Open,
    /// Not seen in a run that looked everywhere it had been seen.
    Fixed,
    /// The owner said it is not a problem.
    NotABug,
}

/// A finding already stored.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Known {
    /// Its root cause, the key.
    pub cause: String,
    /// Where it stands.
    pub status: Status,
    /// The cells it was last seen on.
    pub cells: Vec<String>,
}

/// What to do with a stored finding after a run.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Change {
    /// Seen again: refresh it. An open or not-a-bug finding keeps its status.
    Seen,
    /// It was fixed and has come back.
    Reopen,
    /// Not seen, and the run covered everything it had been seen on.
    Fix,
    /// Not seen, but the run did not look at everywhere it had been seen: leave it.
    Keep,
}

/// What each stored finding becomes. `reported` are the causes the run found; `covered` the cells it looked at.
pub fn reconcile(
    known: &[Known],
    reported: &BTreeSet<String>,
    covered: &BTreeSet<String>,
) -> Vec<(String, Change)> {
    known
        .iter()
        .map(|finding| {
            let change = if reported.contains(&finding.cause) {
                if finding.status == Status::Fixed {
                    Change::Reopen
                } else {
                    Change::Seen
                }
            } else if finding.status == Status::Open
                && !finding.cells.is_empty()
                && finding.cells.iter().all(|cell| covered.contains(cell))
            {
                Change::Fix
            } else {
                Change::Keep
            };
            (finding.cause.clone(), change)
        })
        .collect()
}

/// The cells a run looked at: every screen at every theme and width, as the report labels them (`screen · theme · width`).
pub fn covered_cells(screens: &[String], themes: &[String], widths: &[u32]) -> BTreeSet<String> {
    let mut cells = BTreeSet::new();
    for screen in screens {
        for theme in themes {
            for width in widths {
                cells.insert(format!("{screen} · {theme} · {width}"));
            }
        }
    }
    cells
}

/// The screen a cell label belongs to.
pub fn screen_of(cell: &str) -> &str {
    cell.split(" · ").next().unwrap_or(cell)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn known(cause: &str, status: Status, cells: &[&str]) -> Known {
        Known {
            cause: cause.to_owned(),
            status,
            cells: cells.iter().map(|cell| (*cell).to_owned()).collect(),
        }
    }

    fn set(items: &[&str]) -> BTreeSet<String> {
        items.iter().map(|item| (*item).to_owned()).collect()
    }

    #[test]
    fn a_finding_missing_from_a_run_that_looked_everywhere_is_fixed() {
        let stored = [known("a", Status::Open, &["Home · dark · 390"])];
        let result = reconcile(
            &stored,
            &set(&[]),
            &set(&["Home · dark · 390", "Home · dark · 768"]),
        );
        assert_eq!(result, vec![("a".to_owned(), Change::Fix)]);
    }

    #[test]
    fn a_run_that_skipped_one_of_its_cells_leaves_it_alone() {
        let stored = [known(
            "a",
            Status::Open,
            &["Home · dark · 390", "Editor · dark · 390"],
        )];
        let result = reconcile(&stored, &set(&[]), &set(&["Home · dark · 390"]));
        assert_eq!(result, vec![("a".to_owned(), Change::Keep)]);
    }

    #[test]
    fn a_fixed_finding_that_returns_is_reopened_and_a_dismissed_one_stays_dismissed() {
        let stored = [
            known("a", Status::Fixed, &["x"]),
            known("b", Status::NotABug, &["x"]),
        ];
        let result = reconcile(&stored, &set(&["a", "b"]), &set(&["x"]));
        assert_eq!(
            result,
            vec![
                ("a".to_owned(), Change::Reopen),
                ("b".to_owned(), Change::Seen)
            ]
        );
    }

    #[test]
    fn a_dismissed_finding_is_not_marked_fixed_when_it_goes_quiet() {
        let stored = [known("b", Status::NotABug, &["x"])];
        assert_eq!(
            reconcile(&stored, &set(&[]), &set(&["x"])),
            vec![("b".to_owned(), Change::Keep)]
        );
    }

    #[test]
    fn covered_cells_are_the_product_of_screens_themes_and_widths() {
        let cells = covered_cells(
            &["Home".into()],
            &["dark".into(), "light".into()],
            &[390, 768],
        );
        assert_eq!(cells.len(), 4);
        assert!(cells.contains("Home · light · 768"));
        assert_eq!(screen_of("Home · light · 768"), "Home");
    }
}
