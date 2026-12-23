//! What the writer is held to after it has written: a measurement nobody gave is marked, whatever the model said about it.

use std::fmt::Write as _;

/// The start of a line the owner still has to act on.
const TODO: &str = "TODO:";

/// `section` without the to-do lines that `draft` has already: each section is written on its own, so two can ask for the same
/// thing.
pub(super) fn without_repeated_todos(section: &str, draft: &str) -> String {
    let asked: Vec<&str> = draft
        .lines()
        .map(str::trim)
        .filter(|line| line.starts_with(TODO))
        .collect();
    section
        .lines()
        .filter(|line| !asked.contains(&line.trim()))
        .collect::<Vec<_>>()
        .join("\n")
}

/// `section` with a line to check after every chart that shows a number `given` (the notes and what was read on the web) does
/// not have. A chart looks measured, so an invented one misleads more than an invented sentence.
pub(super) fn with_unsourced_charts_marked(section: &str, given: &str) -> String {
    let known = numbers(given);
    let mut out = String::with_capacity(section.len());
    let mut chart: Option<Chart<'_>> = None;
    for line in section.lines() {
        let _ = writeln!(out, "{line}");
        let trimmed = line.trim();
        match &mut chart {
            None => {
                chart = trimmed.strip_prefix(":::chart").map(|arguments| Chart {
                    title: quoted(arguments),
                    named: false,
                    strange: false,
                });
            }
            Some(open) if trimmed == ":::" => {
                if open.strange {
                    let _ = writeln!(
                        out,
                        "\n{TODO} check this — the numbers in the chart “{}” come from no source or note",
                        open.title
                    );
                }
                chart = None;
            }
            // The first line names the columns, and the first cell of the others their row: "8 threads" there is no measurement.
            Some(open) if !open.named => open.named = true,
            Some(open) => {
                let (_, values) = trimmed.split_once('|').unwrap_or_default();
                open.strange |= numbers(values).iter().any(|value| !known.contains(value));
            }
        }
    }
    out.trim_end().to_owned()
}

struct Chart<'a> {
    title: &'a str,
    /// Its line of column names has been read.
    named: bool,
    strange: bool,
}

fn quoted(arguments: &str) -> &str {
    arguments.split('"').nth(1).unwrap_or("above")
}

/// The numbers `text` writes in digits, in one spelling: `9,800` and `9800` are the same, and so are `2.50` and `2.5`.
fn numbers(text: &str) -> Vec<String> {
    text.split(|c: char| !(c.is_ascii_digit() || matches!(c, '.' | ',')))
        .filter_map(|word| {
            word.trim_matches(['.', ','])
                .replace(',', "")
                .parse::<f64>()
                .ok()
        })
        .map(|value| value.to_string())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const CHART: &str = ":::chart \"Commits by clients\" commits/s higher\nClients | Commits\n1 client | 250\n50 clients | 9800\n:::";

    #[test]
    fn a_chart_of_numbers_from_the_notes_is_left_alone() {
        let notes = "I measured 250 a second alone and 9,800 with 50 clients.";

        assert_eq!(with_unsourced_charts_marked(CHART, notes), CHART);
    }

    #[test]
    fn a_chart_with_a_number_nobody_gave_is_marked_right_after_it() {
        let section = format!("{CHART}\n\nMore text.");

        let marked = with_unsourced_charts_marked(&section, "I measured 250 a second alone.");

        assert_eq!(
            marked,
            format!(
                "{CHART}\n\nTODO: check this — the numbers in the chart “Commits by clients” come from no source or note\n\nMore text."
            )
        );
    }

    #[test]
    fn a_to_do_the_draft_has_already_is_not_asked_twice() {
        let draft = "## One\n\nTODO: you — add your timings\n";

        let section = without_repeated_todos(
            "## Two\n\nTODO: you — add your timings\nTODO: you — add a photo",
            draft,
        );

        assert_eq!(section, "## Two\n\nTODO: you — add a photo");
    }
}
