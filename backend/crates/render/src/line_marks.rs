//! The lines of a piece of code an author marked, and a line as the page draws it.

use std::fmt::Write as _;
use std::ops::RangeInclusive;

/// Lines by number, kept as the ranges they were written in: one asked for up to line 4,000,000,000 costs what a short one does.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub(crate) struct LineSet(Vec<RangeInclusive<usize>>);

impl LineSet {
    /// `"1,3-5"` → 1 and 3 to 5; what is not a line or a range is left out.
    pub(crate) fn parse(spec: &str) -> Self {
        spec.split(',')
            .filter_map(|part| {
                let (from, to) = part.split_once('-').unwrap_or((part, part));
                Some(from.trim().parse().ok()?..=to.trim().parse().ok()?)
            })
            .collect()
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    pub(crate) fn contains(&self, line: usize) -> bool {
        self.0.iter().any(|range| range.contains(&line))
    }

    /// Adds a line after the ones already there, as part of their last range where it follows it.
    pub(crate) fn push(&mut self, line: usize) {
        match self.0.last_mut() {
            Some(last) if *last.end() + 1 == line => *last = *last.start()..=line,
            _ => self.0.push(line..=line),
        }
    }
}

impl FromIterator<RangeInclusive<usize>> for LineSet {
    fn from_iter<I: IntoIterator<Item = RangeInclusive<usize>>>(ranges: I) -> Self {
        Self(
            ranges
                .into_iter()
                .filter(|range| !range.is_empty())
                .collect(),
        )
    }
}

/// Which lines of a fence the author marked: lit (`highlight=`), added (`ins=`), removed (`del=`),
/// and, inside a code project, the lines the opening walkthrough step points at (`focused`).
#[derive(Default)]
pub(crate) struct LineMarks {
    pub(crate) highlighted: LineSet,
    pub(crate) inserted: LineSet,
    pub(crate) deleted: LineSet,
    pub(crate) focused: LineSet,
}

impl LineMarks {
    /// Whether the author marked any line.
    pub(crate) fn any(&self) -> bool {
        !(self.highlighted.is_empty() && self.inserted.is_empty() && self.deleted.is_empty())
    }

    /// Whether a line was added or removed, which puts a sign beside its number.
    pub(crate) fn changes(&self) -> bool {
        !(self.inserted.is_empty() && self.deleted.is_empty())
    }

    /// Writes one source line as the page draws it. Added and removed lines carry a `+` or `−` in the
    /// gutter and hidden text for screen readers, so colour is never the only cue.
    pub(crate) fn push_line(&self, out: &mut String, line_no: usize, text_html: &str) {
        let (mark, sign, spoken) = if self.inserted.contains(line_no) {
            (" add", "+", "added, ")
        } else if self.deleted.contains(line_no) {
            (" del", "\u{2212}", "removed, ")
        } else if self.highlighted.contains(line_no) {
            (" hl", "", "")
        } else {
            ("", "", "")
        };
        let focus = if self.focused.contains(line_no) {
            " foc"
        } else {
            ""
        };
        let _ = write!(
            out,
            r#"<span class="ln{focus}{mark}" data-line="{line_no}"><span class="g">"#
        );
        let _ = if spoken.is_empty() {
            write!(out, "{line_no}")
        } else {
            write!(
                out,
                r#"<span class="sr">{spoken}</span>{line_no}<span class="sg" aria-hidden="true">{sign}</span>"#
            )
        };
        out.push_str(r#"</span><span class="tx">"#);
        out.push_str(text_html);
        out.push_str("</span></span>");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_lines_and_ranges_and_leaves_out_what_is_neither() {
        let lines = LineSet::parse("1, 3-5,x,9-7,,12 - 13");
        let held: Vec<usize> = (0..20).filter(|&line| lines.contains(line)).collect();
        assert_eq!(held, [1, 3, 4, 5, 12, 13]);
    }

    #[test]
    fn a_range_that_never_ends_costs_nothing() {
        let lines = LineSet::parse(&format!("2-{}", usize::MAX));
        assert!(lines.contains(1_000_000) && !lines.contains(1));
    }

    #[test]
    fn a_range_of_no_lines_marks_nothing() {
        assert!(LineSet::parse("9-7").is_empty());
    }

    #[test]
    fn lines_that_follow_each_other_are_one_range() {
        let mut lines = LineSet::default();
        [2, 3, 4, 8].into_iter().for_each(|line| lines.push(line));
        assert_eq!(lines, LineSet::parse("2-4,8"));
    }
}
