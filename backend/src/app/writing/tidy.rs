//! Slips of small models that have one right reading, put right without asking again. The site draws none of them as meant, and no
//! renderer reports them: a table with a column too many is a paragraph full of bars.

use std::borrow::Cow;

/// `text` with its slips put right. Nothing in a code fence is touched, except the line that opens it.
pub fn tidied(text: &str) -> String {
    let mut tidy: Vec<Cow<'_, str>> = Vec::new();
    let mut fence: Option<&str> = None;
    for line in text.split_inclusive('\n') {
        let marks = fence_marks(line);
        match fence {
            Some(open) => {
                let closes = marks.starts_with(open) && line.trim() == marks;
                fence = (!closes).then_some(open);
                tidy.push(line.into());
            }
            None => {
                fence = (!marks.is_empty()).then_some(marks);
                let above = tidy.last().map(Cow::as_ref).unwrap_or_default();
                let line = with_columns_of(above, line).unwrap_or_else(|| plain_quotes(line));
                tidy.push(line);
            }
        }
    }
    tidy.concat()
}

/// The backticks or tildes that open or close a code fence on this line; empty when it does neither.
fn fence_marks(line: &str) -> &str {
    let line = line.trim_start();
    ['`', '~']
        .into_iter()
        .map(|mark| &line[..line.len() - line.trim_start_matches(mark).len()])
        .find(|marks| marks.len() >= 3)
        .unwrap_or_default()
}

/// The line that opens a block or a fence, with plain quotation marks: `title=\"…\"` gives the site no title and no filename. A line
/// that has a plain mark too means its backslashes.
fn plain_quotes(line: &str) -> Cow<'_, str> {
    const ESCAPED: &str = "\\\"";
    let opens = line.trim_start().starts_with(":::") || !fence_marks(line).is_empty();
    let rest = line.replace(ESCAPED, "");
    if opens && rest.len() < line.len() && !rest.contains('"') {
        line.replace(ESCAPED, "\"").into()
    } else {
        line.into()
    }
}

/// The line under a table's headings with as many columns as there are headings, when it has another number.
fn with_columns_of<'a>(headings: &str, line: &'a str) -> Option<Cow<'a, str>> {
    let is_rule = |cell: &&str| {
        let dashes = cell.trim_start_matches(':').trim_end_matches(':');
        !dashes.is_empty() && dashes.bytes().all(|byte| byte == b'-')
    };
    let rules = cells(line)?;
    let wanted = cells(headings)?.len();
    if rules.len() == wanted || !rules.iter().all(is_rule) || cells(headings)?.iter().all(is_rule) {
        return None;
    }
    let columns: Vec<&str> = rules
        .into_iter()
        .chain(std::iter::repeat("---"))
        .take(wanted)
        .collect();
    let indent = &line[..line.len() - line.trim_start().len()];
    let end = &line[line.trim_end().len()..];
    Some(format!("{indent}| {} |{end}", columns.join(" | ")).into())
}

/// The cells of a line of a table; `None` when it has no bar.
fn cells(line: &str) -> Option<Vec<&str>> {
    let line = line.trim();
    let mut cells = Vec::new();
    let mut start = 0;
    for (at, _) in line.match_indices('|') {
        if !line[..at].ends_with('\\') {
            cells.push(line[start..at].trim());
            start = at + 1;
        }
    }
    if cells.is_empty() {
        return None;
    }
    cells.push(line[start..].trim());
    // The bars at both ends hold no cell outside them.
    if line.starts_with('|') {
        cells.remove(0);
    }
    if cells.len() > 1 && line.ends_with('|') {
        cells.pop();
    }
    Some(cells)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_backslash_before_every_quotation_mark_of_an_opening_line_is_taken_out() {
        assert_eq!(
            tidied("```rust filename=\\\"src/main.rs\\\"\nlet a = \"\\\"\";\n```"),
            "```rust filename=\"src/main.rs\"\nlet a = \"\\\"\";\n```"
        );
        let meant = ":::callout tip \"Say \\\"no\\\"\"\nx\n:::";
        assert_eq!(tidied(meant), meant);
    }

    #[test]
    fn the_line_under_the_headings_of_a_table_gets_their_number_of_columns() {
        assert_eq!(
            tidied("| Work | Heap | Wheel |\n|---|:--|---|---|\n| Insert | a | b |"),
            "| Work | Heap | Wheel |\n| --- | :-- | --- |\n| Insert | a | b |"
        );
        assert_eq!(
            tidied("a | b \\| c | d\n--|--\n1 | 2 | 3\n"),
            "a | b \\| c | d\n| -- | -- | --- |\n1 | 2 | 3\n"
        );
    }

    #[test]
    fn what_is_right_or_stands_in_code_is_left_alone() {
        for text in [
            "| a | b |\n|---|---|\n| - | - |\n",
            "Heading\n---\n\n---\n",
            "```md\n| a | b |\n|---|\n:::x \\\"y\\\"\n```\n",
        ] {
            assert_eq!(tidied(text), text);
        }
    }
}
