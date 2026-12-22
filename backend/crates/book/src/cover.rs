//! The book's cover, set in the site's own type: what it is, its title, and what is inside.

use std::fmt::Write as _;

use resvg::tiny_skia::{Pixmap, Transform};

use crate::drawing;
use crate::xml::escape_text;

pub(crate) const WIDTH: u32 = 1600;
pub(crate) const HEIGHT: u32 = 2560;

/// The left edge of the words, past the strip along the spine.
const LEFT: f32 = 170.0;
/// The room a line has.
const LINE: f32 = 1270.0;
const GROUND: &str = "#0b0f14";
const INK: &str = "#f2f5f8";
const QUIET: &str = "#a7b1bd";
const RULE: &str = "#29313b";

const MOST_ENTRIES: usize = 6;
const ENTRY_HEIGHT: f32 = 104.0;
const FOOT: f32 = 2400.0;

pub(crate) struct Cover<'a> {
    pub eyebrow: &'a str,
    pub title: &'a str,
    pub description: &'a str,
    /// The parts of a series or the sections of an article.
    pub entries: &'a [String],
    pub author: &'a str,
    pub site: &'a str,
    /// A colour that reads on the dark ground.
    pub accent: &'a str,
}

/// The cover as a PNG; `None` only when it cannot be drawn at all, and a book without a cover still opens.
pub(crate) fn draw(cover: &Cover<'_>) -> Option<Vec<u8>> {
    let tree = drawing::parse(&cover_svg(cover))?;
    let mut pixels = Pixmap::new(WIDTH, HEIGHT)?;
    resvg::render(&tree, Transform::identity(), &mut pixels.as_mut());
    pixels.encode_png().ok()
}

fn cover_svg(cover: &Cover<'_>) -> String {
    const TITLE_TOP: f32 = 330.0;
    let accent = cover.accent;
    let mut out = format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{WIDTH}\" height=\"{HEIGHT}\">\
         <rect width=\"100%\" height=\"100%\" fill=\"{GROUND}\"/>\
         <rect width=\"44\" height=\"100%\" fill=\"{accent}\"/>"
    );
    MONO.write(
        &mut out,
        LEFT,
        250.0,
        42.0,
        accent,
        &cover.eyebrow.to_uppercase(),
    );

    let (size, lines) = title_lines(cover.title);
    let mut y = TITLE_TOP;
    for line in &lines {
        y += size * 1.06;
        DISPLAY.write(&mut out, LEFT, y, size, INK, line);
    }
    let shown = cover
        .entries
        .len()
        .min(if cover.entries.len() > MOST_ENTRIES {
            MOST_ENTRIES - 1
        } else {
            MOST_ENTRIES
        });
    let left_out = cover.entries.len() - shown;
    let rows = shown + usize::from(left_out > 0);
    let list_top = FOOT - 110.0 - rows as f32 * ENTRY_HEIGHT;

    const DESCRIPTION_SIZE: f32 = 52.0;
    y += 60.0;
    let room = ((list_top - 60.0 - y) / (DESCRIPTION_SIZE * 1.45)).max(0.0) as usize;
    for line in clamped(TEXT.wrap(cover.description, DESCRIPTION_SIZE), room.min(5)) {
        y += DESCRIPTION_SIZE * 1.45;
        TEXT.write(&mut out, LEFT, y, DESCRIPTION_SIZE, QUIET, &line);
    }

    let mut row_top = list_top;
    let mut open_row = |out: &mut String| {
        let _ = write!(
            out,
            "<rect x=\"{LEFT}\" y=\"{row_top}\" width=\"{LINE}\" height=\"2\" fill=\"{RULE}\"/>"
        );
        row_top += ENTRY_HEIGHT;
        row_top - ENTRY_HEIGHT + 67.0
    };
    for (index, entry) in cover.entries.iter().take(shown).enumerate() {
        let baseline = open_row(&mut out);
        MONO.write(
            &mut out,
            LEFT,
            baseline,
            36.0,
            accent,
            &format!("{:02}", index + 1),
        );
        TEXT.write(
            &mut out,
            LEFT + 110.0,
            baseline,
            42.0,
            INK,
            &TEXT.shortened(entry, 42.0, LINE - 110.0),
        );
    }
    if left_out > 0 {
        let baseline = open_row(&mut out);
        TEXT.write(
            &mut out,
            LEFT + 110.0,
            baseline,
            42.0,
            QUIET,
            &format!("and {left_out} more"),
        );
    }
    let _ = write!(
        out,
        "<rect x=\"{LEFT}\" y=\"{}\" width=\"{LINE}\" height=\"2\" fill=\"{RULE}\"/>",
        FOOT - 110.0
    );
    DISPLAY.write(
        &mut out,
        LEFT,
        FOOT,
        46.0,
        INK,
        &TEXT.shortened(cover.author, 46.0, LINE * 0.5),
    );
    let site = MONO.shortened(cover.site, 34.0, LINE * 0.5);
    MONO.write(
        &mut out,
        LEFT + LINE - MONO.width(&site, 34.0),
        FOOT,
        34.0,
        QUIET,
        &site,
    );
    out.push_str("</svg>");
    out
}

/// The title at the largest size that keeps it to a few lines and every word whole.
fn title_lines(title: &str) -> (f32, Vec<String>) {
    const SIZES: [(f32, usize); 5] = [(210.0, 3), (176.0, 4), (146.0, 5), (118.0, 6), (92.0, 8)];
    for (size, most) in SIZES {
        let lines = DISPLAY.wrap(title, size);
        if lines.len() <= most && lines.iter().all(|line| DISPLAY.width(line, size) <= LINE) {
            return (size, lines);
        }
    }
    let (size, most) = SIZES[SIZES.len() - 1];
    (size, clamped(DISPLAY.wrap(title, size), most))
}

/// The first `most` lines, with an ellipsis where the rest is left out.
fn clamped(mut lines: Vec<String>, most: usize) -> Vec<String> {
    if lines.len() > most {
        lines.truncate(most);
        if let Some(last) = lines.last_mut() {
            let kept = last
                .rsplit_once(' ')
                .map_or(last.len(), |(start, _)| start.len());
            last.truncate(kept);
            last.push('…');
        }
    }
    lines
}

/// One of the fonts the cover is set in.
struct Face {
    family: &'static str,
    weight: u16,
    /// Letter spacing in ems.
    tracking: f32,
}

const DISPLAY: Face = Face {
    family: "Inter Display",
    weight: 800,
    tracking: -0.025,
};
const TEXT: Face = Face {
    family: "Inter",
    weight: 400,
    tracking: 0.0,
};
const MONO: Face = Face {
    family: "JetBrains Mono",
    weight: 500,
    tracking: 0.04,
};

impl Face {
    fn write(&self, out: &mut String, x: f32, y: f32, size: f32, fill: &str, text: &str) {
        let Face {
            family,
            weight,
            tracking,
        } = self;
        let _ = write!(
            out,
            "<text x=\"{x}\" y=\"{y}\" fill=\"{fill}\" font-family=\"{family}\" font-weight=\"{weight}\" \
             font-size=\"{size}\" letter-spacing=\"{}\">{}</text>",
            size * tracking,
            escape_text(text)
        );
    }

    fn width(&self, text: &str, size: f32) -> f32 {
        let mut source =
            String::from("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\">");
        self.write(&mut source, 0.0, 0.0, size, "#000", text);
        source.push_str("</svg>");
        drawing::parse(&source)
            .and_then(|tree| tree.root().abs_bounding_box())
            .map_or(0.0, |bounds| bounds.right())
    }

    fn wrap(&self, text: &str, size: f32) -> Vec<String> {
        let space = self.width("n n", size) - 2.0 * self.width("n", size);
        let mut lines: Vec<(String, f32)> = Vec::new();
        for word in text.split_whitespace() {
            let width = self.width(word, size);
            match lines.last_mut() {
                Some((line, used)) if *used + space + width <= LINE => {
                    line.push(' ');
                    line.push_str(word);
                    *used += space + width;
                }
                _ => lines.push((word.to_owned(), width)),
            }
        }
        lines.into_iter().map(|(line, _)| line).collect()
    }

    /// `text`, cut at a word where it would pass `room`.
    fn shortened(&self, text: &str, size: f32, room: f32) -> String {
        if self.width(text, size) <= room {
            return text.to_owned();
        }
        let mut kept = text;
        while let Some((start, _)) = kept.rsplit_once(' ') {
            kept = start;
            let cut = format!("{kept}…");
            if self.width(&cut, size) <= room {
                return cut;
            }
        }
        format!(
            "{}…",
            text.chars()
                .take((room / size) as usize)
                .collect::<String>()
        )
    }
}
