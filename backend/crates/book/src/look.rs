//! What a block draws, as one PNG: for a model that is to say whether a figure can be read, which its source does not show.

use resvg::tiny_skia::{Color, Pixmap, Transform};
use scraper::{ElementRef, Html};

use crate::drawing::{self, Picture};
use crate::figures::by_class;
use crate::page::drawings_in;
use crate::xml::{escape_text, plain_text};

/// More steps than this are too small to read on one sheet.
const MOST_STEPS: usize = 8;
/// Drawings finer than this are only more to send.
const LONGEST_SIDE: f32 = 1600.0;
const SCALE: f32 = 1.5;
const GAP: f32 = 12.0;
const CAPTION: f32 = 24.0;
const STEPS_PER_ROW: usize = 2;

/// The drawing in the rendered `html` of one block, or every step of a sequence with its number and caption. `None` when it draws
/// no SVG on the server: a chart is HTML, and Mermaid is drawn by the reader's browser.
pub fn picture_of(html: &str) -> Option<Vec<u8>> {
    let page = Html::parse_fragment(html);
    let root = page.root_element();
    let captions: Vec<String> = by_class(root, "pl-line").map(plain_text).collect();
    let steps: Vec<Picture> = by_class(root, "pl-step")
        .take(MOST_STEPS)
        .filter_map(first_drawing)
        .collect();
    if steps.is_empty() {
        let only = first_drawing(root)?;
        return sheet(&[(only, "")], 1);
    }
    let told: Vec<(Picture, &str)> = steps
        .into_iter()
        .zip(captions.iter().map(String::as_str))
        .collect();
    sheet(&told, STEPS_PER_ROW)
}

fn first_drawing(element: ElementRef<'_>) -> Option<Picture> {
    drawings_in(element).next().and_then(drawing::from_element)
}

/// The drawings in rows, each under its caption when it has one.
fn sheet(drawings: &[(Picture, &str)], per_row: usize) -> Option<Vec<u8>> {
    let trees: Vec<(usvg::Tree, &str)> = drawings
        .iter()
        .map(|(picture, caption)| Some((drawing::parse(&picture.svg)?, *caption)))
        .collect::<Option<_>>()?;
    let columns = per_row.min(trees.len());
    let cell = trees
        .iter()
        .map(|(tree, _)| tree.size().width())
        .fold(0.0, f32::max);
    let heading = |caption: &str| if caption.is_empty() { 0.0 } else { CAPTION };
    let rows: Vec<f32> = trees
        .chunks(columns)
        .map(|row| {
            row.iter()
                .map(|(tree, caption)| tree.size().height() + heading(caption))
                .fold(0.0, f32::max)
        })
        .collect();
    let width = cell * columns as f32 + GAP * (columns - 1) as f32;
    let height = rows.iter().sum::<f32>() + GAP * (rows.len() - 1) as f32;
    let scale = SCALE.min(LONGEST_SIDE / width.max(height));

    let mut pixels = Pixmap::new(
        (width * scale).ceil() as u32,
        (height * scale).ceil() as u32,
    )?;
    pixels.fill(Color::WHITE);
    let mut top = 0.0;
    for (row, row_height) in trees.chunks(columns).zip(&rows) {
        for (column, (tree, caption)) in row.iter().enumerate() {
            let left = column as f32 * (cell + GAP);
            let place =
                |down: f32| Transform::from_scale(scale, scale).pre_translate(left, top + down);
            if let Some(words) = caption_tree(caption, cell) {
                resvg::render(&words, place(0.0), &mut pixels.as_mut());
            }
            resvg::render(tree, place(heading(caption)), &mut pixels.as_mut());
        }
        top += row_height + GAP;
    }
    pixels.encode_png().ok()
}

fn caption_tree(caption: &str, width: f32) -> Option<usvg::Tree> {
    if caption.is_empty() {
        return None;
    }
    drawing::parse(&format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{width}\" height=\"{CAPTION}\">\
         <text x=\"2\" y=\"16\" font-family=\"Inter\" font-size=\"13\" fill=\"#11161d\">{}</text></svg>",
        escape_text(caption)
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn size(png: &[u8]) -> (u32, u32) {
        let drawn = Pixmap::decode_png(png).expect("a png");
        (drawn.width(), drawn.height())
    }

    const DRAWING: &str = "<svg viewBox=\"0 0 300 100\"><rect x=\"10\" y=\"10\" width=\"280\" height=\"80\" fill=\"var(--acc-bg)\"/></svg>";

    #[test]
    fn a_sequence_is_every_step_on_one_sheet_and_a_chart_is_nothing() {
        let step = |shown: &str| format!("<div class=\"pl-step{shown}\">{DRAWING}</div>");
        let told = "<div class=\"pl-line on\"><b>STEP 1</b><span>Asks</span></div><div class=\"pl-line\"><b>STEP 2</b><span>Answers</span></div>";
        let sequence = format!(
            "<figure class=\"pl\">{}{}{told}</figure>",
            step(" on"),
            step("")
        );

        let one = size(
            &picture_of(&format!("<div class=\"fig-strip\">{DRAWING}</div>")).expect("a picture"),
        );
        let both = size(&picture_of(&sequence).expect("a picture"));

        assert!(both.0 > one.0 && both.1 > one.1, "{one:?} {both:?}");
        assert!(picture_of("<div class=\"chart\"><b>410</b></div>").is_none());
    }
}
