//! Whether a new chart shows only numbers its post gives. A model asked for a chart of four measurements likes to round the
//! series off with a fifth, and a made-up measurement drawn as a bar reads as true as the others.

use std::collections::BTreeSet;

use agent_core::Finding;
use render::directive::{Block, Node};

const CHART: &str = "chart";
const SMALL: [&str; 21] = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
    "twenty",
];
const TENS: [&str; 7] = [
    "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];

/// A number written as a word, in digits.
fn spelled(word: &str) -> Option<String> {
    let word = word.to_lowercase();
    let small = SMALL.iter().position(|name| *name == word);
    let tens = || TENS.iter().position(|name| *name == word);
    small
        .or_else(|| tens().map(|at| (at + 3) * 10))
        .map(|value| value.to_string())
}

/// The numbers in `text`, each as its digits: "1,480" and "1480" are the same one, and so are "four" and "4".
fn numbers(text: &str) -> Vec<String> {
    text.split(|c: char| !(c.is_alphanumeric() || c == '.' || c == ','))
        .filter_map(|word| {
            let word = word.trim_matches(['.', ',']);
            if !word.starts_with(|c: char| c.is_ascii_digit()) {
                return spelled(word);
            }
            let digits: String = word
                .chars()
                .take_while(|c| c.is_ascii_digit() || matches!(c, '.' | ','))
                .filter(|c| *c != ',')
                .collect();
            let shortest = if digits.contains('.') {
                digits.trim_end_matches('0').trim_end_matches('.')
            } else {
                &digits
            };
            Some(shortest.to_owned())
        })
        .collect()
}

fn charts<'a>(blocks: impl Iterator<Item = &'a Block>) -> Vec<&'a Block> {
    blocks
        .flat_map(|block| {
            let own = (block.name == CHART).then_some(block);
            own.into_iter().chain(charts(block.children.iter()))
        })
        .collect()
}

/// The numbers a chart that `after` has and `before` had not shows, and nothing else in `after` says.
pub(super) fn figures_nobody_gave(before: &str, after: &str) -> Option<Finding> {
    let (nodes, _) = render::directive::parse(after);
    let blocks = nodes.iter().filter_map(|node| match node {
        Node::Directive(block) => Some(block),
        Node::Text(_) | Node::Code(_) => None,
    });
    let mut unknown: Vec<String> = Vec::new();
    for chart in charts(blocks) {
        let body = chart.body.trim();
        if body.is_empty() || before.contains(body) {
            continue;
        }
        let given: BTreeSet<String> = numbers(&after.replacen(body, "", 1)).into_iter().collect();
        for number in numbers(body) {
            if !given.contains(&number) && !unknown.contains(&number) {
                unknown.push(number);
            }
        }
    }
    (!unknown.is_empty()).then(|| Finding {
        rule: "figures the post does not give".to_owned(),
        detail: format!(
            "the chart shows {}, which the post does not say; leave out a row nobody measured, or use the text's own figure",
            unknown.join(", ")
        ),
    })
}

#[cfg(test)]
mod tests {
    use super::figures_nobody_gave;

    const POST: &str = "With one worker it handled 410 jobs a second, with four 1,480 and with sixteen 2,600. A job took 3.50 ms.\n";

    fn with_chart(rows: &str) -> String {
        format!("{POST}\n:::chart \"Jobs per second\"\nWorkers | Jobs\n{rows}\n:::\n")
    }

    #[test]
    fn a_row_nobody_measured_is_named_and_the_posts_own_figures_pass_however_they_are_written() {
        let own = with_chart("1 worker | 410\n4 workers | 1480\n16 workers | 2,600\none job | 3.5");
        let rounded_off = with_chart("16 workers | 2,600\n32 workers | 2,650");

        assert_eq!(figures_nobody_gave(POST, &own), None);
        let found = figures_nobody_gave(POST, &rounded_off).expect("a finding");
        assert!(found.detail.contains("shows 32, 2650,"), "{}", found.detail);
    }

    #[test]
    fn a_chart_that_was_there_before_is_not_the_changes_fault() {
        let before = with_chart("32 workers | 2,650");
        let after = format!("{before}\nOne more line.\n");

        assert_eq!(figures_nobody_gave(&before, &after), None);
    }
}
