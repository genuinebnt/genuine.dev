//! A laid out struct as rows of eight bytes: HTML and CSS, so the names stay text at their own size on every screen.

use std::fmt::Write as _;

use super::{Layout, Repr};
use crate::escape::escape_html;
use crate::html::inline_label;

const ROW: u64 = 8;
const CACHE_LINE: u64 = 64;
/// The width of one byte's cell and of one character in it, in pixels: in the reading column, and on a phone 320px wide.
const WIDE: Size = Size {
    byte: 76,
    character: 8,
};
const NARROW: Size = Size {
    byte: 26,
    character: 7,
};

#[derive(Debug, Clone, Copy)]
struct Size {
    byte: u64,
    character: u64,
}

/// A stretch of bytes that holds one field, or nothing.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Run {
    /// The field's place in `Layout::fields`; `None` for padding.
    field: Option<usize>,
    start: u64,
    end: u64,
}

fn runs(layout: &Layout<'_>) -> Vec<Run> {
    let mut runs = Vec::new();
    let mut at = 0;
    for (i, placed) in layout.fields.iter().enumerate() {
        if placed.offset > at {
            runs.push(Run {
                field: None,
                start: at,
                end: placed.offset,
            });
        }
        at = placed.offset + placed.field.shape.size;
        if at > placed.offset {
            runs.push(Run {
                field: Some(i),
                start: placed.offset,
                end: at,
            });
        }
    }
    if layout.size > at {
        runs.push(Run {
            field: None,
            start: at,
            end: layout.size,
        });
    }
    runs
}

/// One drawn row: what stands in it, each with how many of the eight cells it takes. A row that only repeats the one
/// above is folded into it, so a 56 byte array is one row that says so.
#[derive(Debug, PartialEq)]
struct Row {
    offset: u64,
    cells: Vec<(Option<usize>, u64)>,
    /// The bytes a folded row stands for.
    folded: Option<u64>,
}

fn rows(layout: &Layout<'_>) -> Vec<Row> {
    let runs = runs(layout);
    let mut rows: Vec<Row> = Vec::new();
    let mut offset = 0;
    while offset < layout.size {
        let cells: Vec<(Option<usize>, u64)> = runs
            .iter()
            .filter(|run| run.start < offset + ROW && run.end > offset)
            .map(|run| (run.field, run.end.min(offset + ROW) - run.start.max(offset)))
            .collect();
        let whole = matches!(cells.as_slice(), [(_, ROW)]);
        match rows.last_mut() {
            // Only rows of the same cache line fold, so a line's mark is never folded away.
            Some(last) if whole && last.cells == cells && offset % CACHE_LINE != 0 => {
                last.folded = Some(last.folded.unwrap_or(ROW) + ROW);
            }
            _ => rows.push(Row {
                offset,
                cells,
                folded: None,
            }),
        }
        offset += ROW;
    }
    rows
}

fn heading(layout: &Layout<'_>) -> String {
    let align = (layout.of.align > 1).then(|| format!("align({})", layout.of.align));
    let repr = match layout.of.repr {
        Repr::C => Some("C"),
        Repr::Packed => Some("packed"),
        Repr::Rust => None,
    };
    let written: Vec<&str> = repr.into_iter().chain(align.as_deref()).collect();
    if written.is_empty() {
        "Rust's usual order".to_owned()
    } else {
        format!("#[repr({})]", written.join(", "))
    }
}

fn bytes(count: u64) -> String {
    format!("{count} byte{}", if count == 1 { "" } else { "s" })
}

/// The most of a field's name that fits in `span` bytes, and whether it had to become its number. A field that began
/// on an earlier row says so instead of repeating its type.
fn label(layout: &Layout<'_>, field: usize, row: u64, span: u64, size: Size) -> (String, bool) {
    let placed = &layout.fields[field];
    let (name, ty) = (&placed.field.name, &placed.field.written_type);
    let fits = |text: &str| text.chars().count() as u64 * size.character + 4 <= span * size.byte;
    let full = if placed.offset < row {
        format!("{name}, continued")
    } else {
        format!("{name}: {ty}")
    };
    if fits(&full) {
        (full, false)
    } else if fits(name) {
        (name.clone(), false)
    } else {
        ((placed.index + 1).to_string(), true)
    }
}

fn block(out: &mut String, layout: &Layout<'_>) {
    let padding = layout.padding();
    let _ = write!(
        out,
        r#"<div class="mem-block"><div class="mem-head"><span class="mem-title">{} · {}</span><span class="mem-note">{}{}</span></div>"#,
        escape_html(&layout.of.name),
        heading(layout),
        bytes(layout.size),
        if padding == 0 {
            " · no padding".to_owned()
        } else {
            format!(" · {padding} of padding")
        },
    );

    let said: Vec<String> = layout
        .fields
        .iter()
        .map(|placed| {
            format!(
                "{} at byte {}, {}",
                placed.field.name,
                placed.offset,
                bytes(placed.field.shape.size)
            )
        })
        .collect();
    let _ = write!(
        out,
        r#"<span class="mem-said">{}.</span><div class="mem-rows" aria-hidden="true">"#,
        escape_html(&said.join("; "))
    );

    let mut keyed: Vec<(usize, bool, bool)> = Vec::new();
    for row in rows(layout) {
        if layout.size > CACHE_LINE && row.offset % CACHE_LINE == 0 {
            let _ = write!(
                out,
                r#"<span class="mem-line">cache line {}</span>"#,
                row.offset / CACHE_LINE + 1
            );
        }
        let _ = write!(
            out,
            r#"<div class="mem-row"><span class="mem-off">{}</span>"#,
            row.offset
        );
        for (field, span) in &row.cells {
            let folded = row
                .folded
                .map(|count| format!(" · {}", bytes(count)))
                .unwrap_or_default();
            let Some(field) = *field else {
                let word = if *span >= 2 { "padding" } else { "" };
                let _ = write!(
                    out,
                    r#"<span class="mem-cell mem-pad" style="--span: {span}">{word}{folded}</span>"#
                );
                continue;
            };
            let (wide, wide_key) = label(layout, field, row.offset, *span, WIDE);
            let (narrow, narrow_key) = label(layout, field, row.offset, *span, NARROW);
            if wide_key || narrow_key {
                match keyed.iter_mut().find(|(at, ..)| *at == field) {
                    Some(key) => (key.1, key.2) = (key.1 || wide_key, key.2 || narrow_key),
                    None => keyed.push((field, wide_key, narrow_key)),
                }
            }
            let _ = write!(
                out,
                r#"<span class="mem-cell s{}" data-field="{}" data-at="{} · byte {}" style="--span: {span}"><span class="mem-wide">{}{folded}</span><span class="mem-narrow">{}{folded}</span></span>"#,
                layout.fields[field].index % 8 + 1,
                layout.fields[field].index,
                escape_html(&layout.fields[field].field.name),
                layout.fields[field].offset,
                escape_html(&wide),
                escape_html(&narrow),
            );
        }
        out.push_str("</div>");
    }
    out.push_str("</div>");

    if !keyed.is_empty() {
        out.push_str(r#"<ul class="mem-keys" aria-hidden="true">"#);
        for (field, wide, _) in keyed {
            let placed = &layout.fields[field];
            let _ = write!(
                out,
                r#"<li class="s{}{}">{} · {}: {}</li>"#,
                placed.index % 8 + 1,
                if wide { "" } else { " mem-narrow" },
                placed.index + 1,
                escape_html(&placed.field.name),
                escape_html(&placed.field.written_type),
            );
        }
        out.push_str("</ul>");
    }
    out.push_str("</div>");
}

/// Offset, field, type and size of every stretch, padding included.
fn lines(layout: &Layout<'_>) -> Vec<[String; 4]> {
    runs(layout)
        .into_iter()
        .map(|run| {
            let (name, ty) = run
                .field
                .map_or(("(padding)".to_owned(), String::new()), |i| {
                    let field = layout.fields[i].field;
                    (field.name.clone(), field.written_type.clone())
                });
            [
                run.start.to_string(),
                name,
                ty,
                (run.end - run.start).to_string(),
            ]
        })
        .collect()
}

pub(super) fn markdown(layout: &Layout<'_>) -> String {
    let mut out = format!(
        "**{}, {}: {}**\n\n| Offset | Field | Type | Bytes |\n| --- | --- | --- | --- |",
        layout.of.name,
        heading(layout),
        bytes(layout.size)
    );
    for [offset, name, ty, size] in lines(layout) {
        // A `|` in a type would end the cell.
        let _ = write!(
            out,
            "\n| {offset} | {name} | {} | {size} |",
            ty.replace('|', "\\|")
        );
    }
    out
}

/// What the last layout changes about the first, when they are the same struct laid out twice.
fn difference(layouts: &[Layout<'_>]) -> Option<String> {
    let (first, last) = (layouts.first()?, layouts.last()?);
    if first.of.fields != last.of.fields || first.size == last.size {
        return None;
    }
    let apart = first.size.abs_diff(last.size);
    let (change, more) = if last.size < first.size {
        ("smaller", "less")
    } else {
        ("larger", "more")
    };
    let percent = (apart as f64 / first.size as f64 * 100.0).round();
    // One byte in each of a million is a megabyte, so the difference needs no other arithmetic.
    Some(format!(
        "<b>{} instead of {}</b>, {percent}% {change}. A million of them take {apart} MB {more}.",
        bytes(last.size),
        first.size
    ))
}

pub(super) fn figure(caption: Option<&str>, layouts: &[Layout<'_>]) -> String {
    let mut blocks = String::new();
    let mut tables = String::new();
    for layout in layouts {
        block(&mut blocks, layout);
        let _ = write!(
            tables,
            r#"<div class="fig-table"><table><caption>{} · {}</caption><thead><tr><th scope="col">Offset</th><th scope="col">Field</th><th scope="col">Bytes</th></tr></thead><tbody>"#,
            escape_html(&layout.of.name),
            heading(layout),
        );
        for [offset, name, ty, size] in lines(layout) {
            let _ = if ty.is_empty() {
                write!(
                    tables,
                    r#"<tr class="mem-gap"><td>{offset}</td><th scope="row">padding</th><td>{size}</td></tr>"#
                )
            } else {
                write!(
                    tables,
                    r#"<tr><td>{offset}</td><th scope="row">{} <span class="mem-type">{}</span></th><td>{size}</td></tr>"#,
                    escape_html(&name),
                    escape_html(&ty)
                )
            };
        }
        tables.push_str("</tbody></table></div>");
    }
    let difference = difference(layouts)
        .map(|said| format!(r#"<p class="mem-change"><span>{said}</span></p>"#))
        .unwrap_or_default();
    let caption = match caption.map(str::trim).filter(|caption| !caption.is_empty()) {
        Some(caption) => inline_label(caption),
        None => format!("{}, byte by byte", escape_html(&layouts[0].of.name)),
    };
    let caption = format!("{caption} · {ROW} bytes to a row");
    format!(
        r#"<figure class="memory" data-figure><div class="mem-card">{blocks}{difference}<details class="fig-data"><summary>Show the offsets</summary><div class="mem-tables">{tables}</div></details></div><figcaption>{caption}</figcaption></figure>"#
    )
}

#[cfg(test)]
mod tests {
    use super::super::{lay_out, parse};
    use super::*;
    use crate::html::MarkdownRenderer;
    use crate::types::{NoLinkTargets, Renderer};

    fn drawn(body: &str) -> String {
        MarkdownRenderer::new()
            .render(&format!(":::memory\n{body}\n:::"), &NoLinkTargets)
            .html
    }

    #[test]
    fn a_long_array_is_one_row_that_says_how_long_it_is() {
        let structs = parse("struct Slot repr=C\nhead: u64\nbytes: [u8; 56]").expect("a struct");

        let rows = rows(&lay_out(&structs[0]));

        assert_eq!(rows.len(), 2);
        assert_eq!((rows[1].offset, rows[1].folded), (8, Some(56)));
    }

    #[test]
    fn two_layouts_of_one_struct_say_what_the_second_changes() {
        let fields = "a: bool\nb: u64\nc: u16";

        let shrunk = drawn(&format!("struct N repr=C\n{fields}\ncompare repr=Rust"));
        let grown = drawn(&format!("struct N\n{fields}\ncompare repr=C"));
        let others = drawn("struct N\na: u8\nstruct M\nb: u64");

        assert!(
            shrunk.contains(
                "<b>16 bytes instead of 24</b>, 33% smaller. A million of them take 8 MB less."
            ),
            "{shrunk}"
        );
        assert!(
            grown.contains("50% larger. A million of them take 8 MB more."),
            "{grown}"
        );
        assert!(!others.contains("instead of"), "{others}");
    }

    #[test]
    fn a_field_that_crosses_rows_says_it_continues() {
        let html = drawn("struct P repr=packed\na: u8\nbody: u64");

        assert!(
            html.contains(">body: u64<") && html.contains(">body<"),
            "{html}"
        );
    }

    #[test]
    fn a_struct_past_one_cache_line_marks_where_each_begins() {
        let html = drawn("struct Big repr=C\na: [u8; 64]\nb: u64");

        assert!(
            html.contains("cache line 1") && html.contains("cache line 2"),
            "{html}"
        );
    }

    #[test]
    fn a_name_too_long_for_its_byte_becomes_a_number_with_a_key() {
        let html = drawn("struct F repr=C\nis_really_dirty: bool\nn: u32");

        assert!(
            html.contains(r#"<span class="mem-narrow">1</span>"#),
            "{html}"
        );
        assert!(html.contains("1 · is_really_dirty: bool</li>"), "{html}");
    }

    #[test]
    fn names_and_types_are_shown_as_written_and_never_as_markup() {
        let html = drawn("struct <img>\n<b>: Box<<script>>");

        assert!(
            !html.contains("<img") && !html.contains("<script") && !html.contains("<b>"),
            "{html}"
        );
    }
}
