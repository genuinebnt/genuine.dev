//! `:::chart`: a bar chart from a table of numbers (ADR 2026-12-22-data-blocks).
//!
//! It is HTML and CSS, not a drawing: the labels and values stay text at their own size on every screen, the bars turn from
//! columns into rows where the column is narrow, and nothing has to run in the reader's browser.

use std::fmt::Write as _;

use crate::directive::{Args, Block};
use crate::escape::escape_html;
use crate::html::inline_label;
use crate::types::Diagnostic;

/// The series colours the stylesheet has, kept apart for colour blind readers (`--series-1` to `--series-8`).
const MAX_SERIES: usize = 8;
const MAX_ROWS: usize = 24;
/// The room a column chart has in the reading column, and the width of one character of its 12px mono labels, in pixels.
const COLUMNS_ROOM: usize = 620;
const CHARACTER: usize = 8;
const BAR: usize = 36;
const GROUP_GAP: usize = 16;
/// How many steps of the axis the largest value is spread over, about.
const TICKS: f64 = 5.0;
/// Below this many times, a gap is noise rather than a finding.
const WORTH_SAYING: f64 = 1.1;

/// The numbers of a chart: what is being compared (rows), under which conditions (series).
#[derive(Debug, PartialEq)]
pub(crate) struct Table {
    category: String,
    series: Vec<String>,
    rows: Vec<Row>,
}

#[derive(Debug, PartialEq)]
struct Row {
    label: String,
    /// The number, and the words it was written with: `1,200` is shown as `1,200`.
    values: Vec<(f64, String)>,
}

/// How far apart one series puts two rows.
struct Gap<'a> {
    series: &'a str,
    most: &'a str,
    least: &'a str,
    times: f64,
}

/// The cells of one line, or nothing for the `|---|` line a Markdown table carries.
fn cells(line: &str) -> Option<Vec<&str>> {
    let line = line.trim();
    let line = line.strip_prefix('|').unwrap_or(line);
    let line = line.strip_suffix('|').unwrap_or(line);
    let cells: Vec<&str> = line.split('|').map(str::trim).collect();
    let ruled = cells
        .iter()
        .all(|cell| !cell.is_empty() && cell.chars().all(|c| matches!(c, '-' | ':')));
    (!ruled).then_some(cells)
}

fn number(cell: &str) -> Option<f64> {
    let value: f64 = cell.replace([',', '_'], "").parse().ok()?;
    (value.is_finite() && value >= 0.0).then_some(value)
}

/// Reads the body: a header line naming the categories and each series, then one line per category.
pub(crate) fn parse(body: &str) -> Result<Table, String> {
    let mut lines = body
        .lines()
        .filter(|line| !line.trim().is_empty())
        .filter_map(cells);
    let header = lines.next().ok_or("it has no numbers")?;
    let [category, series @ ..] = header.as_slice() else {
        return Err("it has no numbers".to_owned());
    };
    if series.is_empty() {
        return Err(
            "the first line names the categories and then each series, separated by `|`".to_owned(),
        );
    }
    if series.len() > MAX_SERIES {
        return Err(format!(
            "it has {} series; {MAX_SERIES} can be told apart",
            series.len()
        ));
    }
    let mut rows = Vec::new();
    for line in lines {
        let [label, values @ ..] = line.as_slice() else {
            continue;
        };
        if values.len() != series.len() {
            return Err(format!(
                "`{label}` has {} values for {} series",
                values.len(),
                series.len()
            ));
        }
        let values = values
            .iter()
            .map(|cell| {
                number(cell)
                    .map(|value| (value, (*cell).to_owned()))
                    .ok_or_else(|| format!("`{cell}` in `{label}` is not a number of zero or more"))
            })
            .collect::<Result<_, _>>()?;
        rows.push(Row {
            label: (*label).to_owned(),
            values,
        });
    }
    match rows.len() {
        0 => Err("it has a header and no rows".to_owned()),
        count if count > MAX_ROWS => {
            Err(format!("it has {count} rows; {MAX_ROWS} fit in one chart"))
        }
        _ => Ok(Table {
            category: (*category).to_owned(),
            series: series.iter().map(|name| (*name).to_owned()).collect(),
            rows,
        }),
    }
}

impl Table {
    /// The same numbers as a Markdown table, for a reader without the chart (feeds, print, cross-posts).
    pub(crate) fn to_markdown(&self) -> String {
        let line = |cells: Vec<&str>| format!("| {} |", cells.join(" | "));
        let mut header = vec![self.category.as_str()];
        header.extend(self.series.iter().map(String::as_str));
        let mut out = vec![line(header), line(vec!["---"; self.series.len() + 1])];
        for row in &self.rows {
            let mut cells = vec![row.label.as_str()];
            cells.extend(row.values.iter().map(|(_, written)| written.as_str()));
            out.push(line(cells));
        }
        out.join("\n")
    }

    /// The characters of the longest value as written.
    fn longest_value(&self) -> usize {
        self.rows
            .iter()
            .flat_map(|row| {
                row.values
                    .iter()
                    .map(|(_, written)| written.chars().count())
            })
            .max()
            .unwrap_or(1)
    }

    /// Whether every bar, its value and each category's name fit side by side; otherwise the bars run across the page,
    /// one under another, where nothing can collide.
    fn fits_as_columns(&self) -> bool {
        // A reader can turn the values into multiples (`14.1×`, `0.17×`), which need their room too.
        let value = self.longest_value().max("0.17×".chars().count()) * CHARACTER;
        let group = if self.series.len() == 1 {
            BAR.max(value)
        } else {
            self.series.len() * BAR.max(value)
        };
        let label = self
            .rows
            .iter()
            .map(|row| row.label.chars().count())
            .max()
            .unwrap_or(0)
            * CHARACTER;
        self.rows.len() * (group.max(label) + GROUP_GAP) <= COLUMNS_ROOM
    }

    /// The series whose largest value is the most times its smallest: its place, then the two rows and the ratio.
    fn widest_gap(&self) -> Option<Gap<'_>> {
        (0..self.series.len())
            .filter_map(|series| {
                let of = |row: &Row| row.values[series].0;
                let by_value = |a: &&Row, b: &&Row| of(a).total_cmp(&of(b));
                let most = self.rows.iter().max_by(by_value)?;
                let least = self.rows.iter().min_by(by_value)?;
                let times = of(most) / of(least);
                (of(least) > 0.0 && times >= WORTH_SAYING).then_some(Gap {
                    series: &self.series[series],
                    most: &most.label,
                    least: &least.label,
                    times,
                })
            })
            .max_by(|a, b| a.times.total_cmp(&b.times))
    }

    /// The end of the axis and the distance between its marks: round numbers that hold the largest value.
    fn axis(&self) -> (f64, f64) {
        let largest = self
            .rows
            .iter()
            .flat_map(|row| row.values.iter().map(|(value, _)| *value))
            .fold(0.0_f64, f64::max);
        if largest <= 0.0 {
            return (1.0, 1.0);
        }
        let rough = largest / TICKS;
        let power = 10.0_f64.powf(rough.log10().floor());
        let step = [1.0, 2.0, 2.5, 5.0, 10.0]
            .into_iter()
            .map(|multiple| multiple * power)
            .find(|step| *step >= rough)
            .unwrap_or(rough);
        ((largest / step).ceil() * step, step)
    }
}

/// What the opening line says: `"Title" [unit] [lower|higher]`.
pub(crate) struct Heading<'a> {
    pub title: &'a str,
    unit: Option<&'a str>,
    better: Option<&'a str>,
}

pub(crate) fn heading(args: &Args) -> Heading<'_> {
    let words = (1..args.len()).filter_map(|index| args.word(index));
    let (mut unit, mut better) = (None, None);
    for word in words {
        match word {
            "lower" | "higher" => better = Some(word),
            _ => unit = Some(word),
        }
    }
    Heading {
        title: args.quoted(0).unwrap_or_default(),
        unit,
        better,
    }
}

/// The figure, or nothing and a diagnostic when the numbers cannot be read: a wrong chart is worse than none.
pub(crate) fn render(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let heading = heading(&args);
    let mut report = |message: String| {
        diagnostics.push(Diagnostic {
            line: block.line,
            message: format!("`:::chart`: {message}"),
        });
    };
    if heading.title.trim().is_empty() {
        report("give it a title in quotes that says what is measured".to_owned());
    }
    match parse(&block.body) {
        Ok(table) => figure(&heading, &table),
        Err(message) => {
            report(message);
            String::new()
        }
    }
}

/// Whether `title` already says `category` as a word of its own, in any case.
fn names(title: &str, category: &str) -> bool {
    let words = |text: &str| {
        let apart: Vec<&str> = text
            .split(|letter: char| !letter.is_alphanumeric())
            .filter(|word| !word.is_empty())
            .collect();
        format!(" {} ", apart.join(" ").to_lowercase())
    };
    words(title).contains(&words(category))
}

fn figure(heading: &Heading<'_>, table: &Table) -> String {
    let (end, step) = table.axis();
    let title = inline_label(heading.title);
    let unit = heading
        .unit
        .map(|unit| format!(", {}", escape_html(unit)))
        .unwrap_or_default();
    let note = heading
        .better
        .map(|better| format!(r#"<span class="chart-note">{better} is better</span>"#))
        .unwrap_or_default();

    let mut legend = String::new();
    if table.series.len() > 1 {
        legend.push_str(r#"<ul class="chart-legend" aria-hidden="true">"#);
        for (i, name) in table.series.iter().enumerate() {
            let _ = write!(
                legend,
                r#"<li class="s{}">{}</li>"#,
                i + 1,
                inline_label(name)
            );
        }
        legend.push_str("</ul>");
    }

    let mut ticks = String::new();
    let count = (end / step).round() as u32;
    for i in 0..=count {
        let value = f64::from(i) * step;
        let _ = write!(
            ticks,
            r#"<span style="--at: {:.4}">{}</span>"#,
            value / end,
            tick(value, step)
        );
    }

    let mut groups = String::new();
    for row in &table.rows {
        let _ = write!(
            groups,
            r#"<li class="chart-group"><span class="chart-label">{}</span><span class="chart-bars">"#,
            inline_label(&row.label)
        );
        for (i, ((value, written), name)) in row.values.iter().zip(&table.series).enumerate() {
            let _ = write!(
                groups,
                r#"<span class="chart-bar s{}" data-n="{value}" style="--v: {:.4}"><span class="chart-said">{}: </span><b>{}</b></span>"#,
                i + 1,
                value / end,
                escape_html(name),
                escape_html(written),
            );
        }
        groups.push_str("</span></li>");
    }

    let mut numbers = String::from("<table><thead><tr>");
    for name in std::iter::once(&table.category).chain(&table.series) {
        let _ = write!(numbers, r#"<th scope="col">{}</th>"#, inline_label(name));
    }
    numbers.push_str("</tr></thead><tbody>");
    for row in &table.rows {
        let _ = write!(
            numbers,
            r#"<tr><th scope="row">{}</th>"#,
            inline_label(&row.label)
        );
        for (_, written) in &row.values {
            let _ = write!(numbers, "<td>{}</td>", escape_html(written));
        }
        numbers.push_str("</tr>");
    }
    numbers.push_str("</tbody></table>");

    let gap = table
        .widest_gap()
        .map(|gap| {
            let at = if table.series.len() > 1 {
                format!(", {}", inline_label(gap.series))
            } else {
                String::new()
            };
            format!(
                r#"<p class="chart-gap">Widest gap{at}: <b>{}</b> is <b>{}</b> {}</p>"#,
                inline_label(gap.most),
                times(gap.times),
                inline_label(gap.least)
            )
        })
        .unwrap_or_default();

    let by = if table.category.is_empty() || names(heading.title, &table.category) {
        String::new()
    } else {
        format!(" by {}", inline_label(&table.category))
    };
    let shape = if table.fits_as_columns() {
        "chart"
    } else {
        "chart chart-rows"
    };
    let chars = table.longest_value();
    format!(
        r#"<figure class="{shape}" data-figure><div class="chart-card"><div class="chart-head"><span class="chart-title">{title}{unit}</span>{note}</div>{legend}<div class="chart-plot" style="--chars: {chars}"><div class="chart-axis" aria-hidden="true">{ticks}</div><ul class="chart-groups">{groups}</ul></div>{gap}<details class="fig-data"><summary>Show the numbers</summary><div class="fig-table">{numbers}</div></details></div><figcaption>{title}{by}</figcaption></figure>"#
    )
}

/// `14.1×`, and `120×` where a decimal would say nothing. `frontend/lib/chartCompare.ts` writes them the same way.
fn times(ratio: f64) -> String {
    if ratio >= 100.0 {
        format!("{ratio:.0}×")
    } else {
        format!("{}×", (ratio * 10.0).round() / 10.0)
    }
}

/// An axis mark, with as many decimals as the step needs.
fn tick(value: f64, step: f64) -> String {
    let decimals = (0..6)
        .find(|places| {
            let scaled = step * 10.0_f64.powi(*places);
            (scaled - scaled.round()).abs() < 1e-6
        })
        .unwrap_or(6);
    format!("{value:.*}", decimals as usize)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::html::MarkdownRenderer;
    use crate::types::{NoLinkTargets, Renderer};

    #[test]
    fn the_widest_gap_is_said_with_the_series_it_is_in() {
        let (html, _) = drawn(LATENCY);

        assert!(
            html.contains("Widest gap, 32 threads: <b>Mutex</b> is <b>2.2×</b> Channel"),
            "{html}"
        );
    }

    #[test]
    fn no_gap_is_said_against_a_zero_or_between_equals() {
        for body in ["a | n\nx | 0\ny | 4", "a | n\nx | 4\ny | 4", "a | n\nx | 4"] {
            assert!(
                parse(body).expect("a table").widest_gap().is_none(),
                "{body}"
            );
        }
    }

    const LATENCY: &str = ":::chart \"p99 latency\" ms lower\nqueue | 8 threads | 32 threads\nMutex | 104 | 410\nChannel | 62 | 190\n:::";

    fn drawn(markdown: &str) -> (String, Vec<String>) {
        let rendered = MarkdownRenderer::new().render(markdown, &NoLinkTargets);
        (
            rendered.html,
            rendered
                .diagnostics
                .into_iter()
                .map(|d| d.message)
                .collect(),
        )
    }

    #[test]
    fn every_bar_says_its_series_and_value_and_is_sized_against_a_round_axis_end() {
        let (html, problems) = drawn(LATENCY);

        assert!(problems.is_empty(), "{problems:?}");
        assert!(
            html.contains(
                r#"style="--v: 0.8200"><span class="chart-said">32 threads: </span><b>410</b>"#
            ),
            "{html}"
        );
        assert!(
            html.contains(r#"<span style="--at: 1.0000">500</span>"#),
            "{html}"
        );
        assert!(html.contains("p99 latency, ms") && html.contains("lower is better"));
        assert!(html.contains("<figcaption>p99 latency by queue</figcaption>"));
    }

    #[test]
    fn the_caption_does_not_repeat_a_category_its_title_names() {
        let (html, _) = drawn(
            ":::chart \"Throughput levels off as workers are added\" jobs/s higher\nWorkers | Jobs\n1 | 410\n4 | 1480\n:::",
        );

        assert!(
            html.contains("<figcaption>Throughput levels off as workers are added</figcaption>"),
            "{html}"
        );
    }

    #[test]
    fn a_header_that_names_no_category_opens_with_an_empty_cell() {
        let (html, problems) =
            drawn(":::chart \"p99 wait\" ms\n|  | p99 wait\nMutex | 48\nRwLock | 14\n:::");

        assert!(problems.is_empty(), "{problems:?}");
        assert!(html.contains("<figcaption>p99 wait</figcaption>"), "{html}");
    }

    #[test]
    fn a_markdown_table_body_reads_the_same_as_bare_rows() {
        let bare = parse("queue | ms\nMutex | 1,200").expect("bare rows");
        let ruled = parse("| queue | ms |\n|---|--:|\n| Mutex | 1,200 |").expect("a table");

        assert_eq!(bare, ruled);
        assert_eq!(
            bare.to_markdown(),
            "| queue | ms |\n| --- | --- |\n| Mutex | 1,200 |"
        );
    }

    #[test]
    fn numbers_that_cannot_be_drawn_are_named_and_no_chart_is_shown() {
        for (body, named) in [
            ("queue | ms\nMutex | fast", "`fast` in `Mutex`"),
            ("queue | ms\nMutex | -3", "`-3`"),
            ("queue | a | b\nMutex | 1", "1 values for 2 series"),
            ("queue | ms", "no rows"),
            ("just words", "separated by `|`"),
        ] {
            let (html, problems) = drawn(&format!(":::chart \"t\"\n{body}\n:::"));

            assert!(!html.contains("chart-card"), "{html}");
            assert!(
                problems.iter().any(|p| p.contains(named)),
                "{body}: {problems:?}"
            );
        }
    }

    #[test]
    fn labels_are_shown_as_written_and_never_as_markup() {
        let (html, _) = drawn(":::chart \"<img src=x>\"\n<b>q | <script>\n<i>r | 1\n:::");

        assert!(
            !html.contains("<img") && !html.contains("<script") && !html.contains("<i>r"),
            "{html}"
        );
    }

    #[test]
    fn a_chart_too_crowded_for_columns_runs_its_bars_across() {
        let (few, _) = drawn(LATENCY);
        let many: String = (1..=12)
            .map(|n| format!("case number {n} | 10 | 20\n"))
            .collect();
        let (crowded, _) = drawn(&format!(":::chart \"t\"\nname | a | b\n{many}:::"));

        assert!(
            few.contains(r#"<figure class="chart" data-figure>"#),
            "{few}"
        );
        assert!(
            crowded.contains(r#"<figure class="chart chart-rows" data-figure>"#),
            "{crowded}"
        );
    }

    #[test]
    fn small_and_zero_values_get_a_readable_axis() {
        assert_eq!(parse("a | b\nx | 0.03").expect("rows").axis(), (0.03, 0.01));
        assert_eq!(parse("a | b\nx | 0").expect("rows").axis(), (1.0, 1.0));
        assert_eq!(tick(0.02, 0.01), "0.02");
        assert_eq!(tick(250.0, 250.0), "250");
    }
}
