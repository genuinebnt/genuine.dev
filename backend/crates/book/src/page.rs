//! One rendered page as the body of a book chapter.
//!
//! The site's HTML assumes a browser that runs scripts. Here every block becomes something that can be read on paper:
//! controls are left out, what they hide (tabs, folded parts, the steps of a player, a project's files) is laid out in
//! full and in order, drawings become pictures, and what only works live ends with a link to that spot on the site.

use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;

use scraper::{ElementRef, Html, Node};

use crate::drawing::{self, Picture};
use crate::figures::{self, by_class, has_class, text_of};
use crate::notation;
use crate::xml::{escape_attribute, escape_text, plain_text};

/// A file inside the book.
pub(crate) struct Asset {
    pub path: String,
    pub media_type: &'static str,
    pub bytes: Vec<u8>,
}

/// What a page needs to know about the book around it.
pub(crate) struct Surroundings<'a> {
    pub site_url: &'a str,
    /// The page's own path on the site.
    pub path: &'a str,
    /// The chapters by their path on the site: the file each is in and the ids it holds.
    pub chapters: &'a HashMap<String, ChapterPlace>,
    pub uploads: &'a HashMap<String, Vec<u8>>,
    /// Starts the names of the page's pictures, so chapters never share one.
    pub asset_prefix: String,
}

pub(crate) struct ChapterPlace {
    pub file: String,
    pub ids: HashSet<String>,
}

pub(crate) struct Heading {
    pub id: String,
    pub text: String,
}

pub(crate) struct Page {
    pub body: String,
    /// The page's own sections, for the contents.
    pub headings: Vec<Heading>,
    pub assets: Vec<Asset>,
    pub has_math: bool,
}

/// Every id in a rendered page, so links from other chapters can be checked before they are written.
pub(crate) fn ids_of(html: &str) -> HashSet<String> {
    let page = Html::parse_fragment(html);
    let mut ids: HashSet<String> = page
        .root_element()
        .descendent_elements()
        .filter_map(|element| element.value().attr("id"))
        .map(str::to_owned)
        .collect();
    ids.extend((1..=numbered_figures(page.root_element())).map(figure_id));
    ids
}

/// The names of the uploaded files a rendered page shows.
pub fn upload_names(html: &str) -> Vec<String> {
    Html::parse_fragment(html)
        .root_element()
        .descendent_elements()
        .filter(|element| element.value().name() == "img")
        .filter_map(|image| {
            Some(
                image
                    .value()
                    .attr("src")?
                    .strip_prefix("/uploads/")?
                    .to_owned(),
            )
        })
        .collect()
}

fn numbered_figures(root: ElementRef<'_>) -> usize {
    root.descendent_elements()
        .filter(|element| is_numbered(*element))
        .count()
}

fn is_numbered(element: ElementRef<'_>) -> bool {
    element.value().name() == "figure" && element.value().attr("data-figure").is_some()
}

/// The id the site gives the nth captioned figure (`figureId` in `figures.ts`).
fn figure_id(number: usize) -> String {
    format!("figure-{number}")
}

pub(crate) fn convert(html: &str, around: &Surroundings<'_>) -> Page {
    let parsed = Html::parse_fragment(html);
    let mut writer = Writer {
        around,
        out: String::with_capacity(html.len()),
        used_ids: HashSet::new(),
        own_ids: ids_of(html),
        figure_count: numbered_figures(parsed.root_element()),
        figures_written: 0,
        headings: Vec::new(),
        assets: Vec::new(),
        has_math: false,
        prose: false,
        boxed: 0,
    };
    writer.children(parsed.root_element());
    Page {
        body: writer.out,
        headings: writer.headings,
        assets: writer.assets,
        has_math: writer.has_math,
    }
}

/// Elements that only make sense in a browser, left out along with their contents.
const LEFT_OUT: &[&str] = &[
    "script", "style", "button", "template", "iframe", "video", "audio", "canvas", "object",
    "embed", "form", "select", "textarea", "link", "meta", "noscript", "source",
];

/// Parts of the site's blocks that are decoration or controls.
const LEFT_OUT_CLASSES: &[&str] = &[
    "anchor",
    "icard-icon",
    "tl-icon",
    "sp",
    "uses-h2-bar",
    "nr-spine",
    "npi-bar-wrap",
    "sr",
    "footnote-backref",
];

/// Elements written as they are; any other keeps only its contents.
const KEPT: &[&str] = &[
    "p",
    "div",
    "span",
    "a",
    "ul",
    "ol",
    "li",
    "dl",
    "dt",
    "dd",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "del",
    "ins",
    "mark",
    "small",
    "sub",
    "sup",
    "code",
    "pre",
    "kbd",
    "samp",
    "var",
    "abbr",
    "cite",
    "q",
    "blockquote",
    "figure",
    "figcaption",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "br",
    "hr",
    "wbr",
    "section",
    "article",
    "aside",
    "time",
    "caption",
];

const VOID: &[&str] = &["br", "hr", "wbr"];

/// Blocks of named things, by the class of one of them: the class of its name, and of the small line beside it.
const ITEMS: &[(&str, &str, &str)] = &[
    ("decision", "decision-title", ""),
    ("concept-card", "concept-name", "concept-domain"),
    ("cov-item", "cov-service", ""),
    ("stack-item", "stack-crate", ""),
    ("svc-card", "svc-name", "svc-owns"),
    ("icard", "icard-title", ""),
    ("tl-item", "tl-title", "tl-year"),
    ("uses-item", "ui-name", "ui-tag"),
    ("now-status-card", "nsc-val", "nsc-label"),
    ("now-reading", "nr-title", "nr-author"),
];

/// Rows of small labels, which read as one sentence.
const CHIP_ROWS: &[&str] = &["meta-row", "svc-tags", "now-chip-row"];

struct Writer<'a> {
    around: &'a Surroundings<'a>,
    out: String,
    used_ids: HashSet<String>,
    own_ids: HashSet<String>,
    figure_count: usize,
    figures_written: usize,
    headings: Vec<Heading>,
    assets: Vec<Asset>,
    has_math: bool,
    /// Inside a paragraph's words, where `$…$` is a formula and "Figure 3" a link.
    prose: bool,
    /// How many blocks deep: a heading inside a card is not a section of the chapter.
    boxed: usize,
}

impl Writer<'_> {
    fn children(&mut self, element: ElementRef<'_>) {
        for child in element.children() {
            match child.value() {
                Node::Text(text) => self.words(text),
                Node::Element(_) => {
                    if let Some(child) = ElementRef::wrap(child) {
                        self.element(child);
                    }
                }
                _ => {}
            }
        }
    }

    fn element(&mut self, element: ElementRef<'_>) {
        let name = element.value().name();
        if LEFT_OUT.contains(&name)
            || element
                .value()
                .classes()
                .any(|class| LEFT_OUT_CLASSES.contains(&class))
        {
            return;
        }
        let is = |class| has_class(element, class);
        match name {
            "svg" => return self.loose_drawing(element),
            "img" => return self.image(element),
            "input" => return self.task_box(element),
            "a" if is("link-card") => return self.linked(element, element),
            "a" => return self.link(element),
            "table" => return self.table(element),
            "details" => return self.fold(element),
            "sup" if is("footnote-ref") => return self.footnote_mark(element),
            "section" if is("footnotes") => return self.footnotes(element),
            "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => return self.heading(element),
            "figure" if is("cb") => return self.code_block(element),
            "figure" if is("pl") => return self.steps(element),
            "figure" if is("cp") => return self.project(element),
            "figure" if is("chart") => return self.chart(element),
            "figure" if is("memory") => return self.memory(element),
            "figure" if is("explore") => return self.explore(element),
            "figure" if is("toy") => return self.toy(element),
            "figure" if is("trace") => return self.trace(element),
            "figure" if is("video") => {
                if let Some(play) = by_class(element, "vid-play").next() {
                    self.linked(element, play);
                }
                return;
            }
            "figure" | "div" if is("diagram-wrap") => return self.diagram(element),
            "div" if is("mermaid-wrap") => return self.mermaid(element),
            "div" if is("math-block") => return self.math_block(element),
            "span" if element.value().attr("data-math-style").is_some() => {
                return self.formula(element);
            }
            "div" if is("tabs-wrap") => return self.tabs(element),
            "div" if is("steps-wrap") => return self.instructions(element),
            "div" if is("tab-h") => {
                self.out.push_str("<p class=\"tab-h\">");
                self.children(element);
                self.out.push_str("</p>");
                return;
            }
            "div" if is("callout") => return self.callout(element),
            "div" if is("aside") => return self.aside(element),
            "div" if is("now-prog-item") => return self.progress(element),
            _ => {}
        }
        if let Some(chips) = CHIP_ROWS.iter().find(|class| is(class)) {
            return self.chips(element, chips);
        }
        if let Some((_, title, beside)) = ITEMS.iter().find(|(class, ..)| is(class)) {
            return self.item(element, title, beside);
        }
        let holds_items = element
            .child_elements()
            .any(|child| ITEMS.iter().any(|(class, ..)| has_class(child, class)));
        if name == "div" && holds_items {
            self.out.push_str("<div class=\"items\">");
            self.children(element);
            self.out.push_str("</div>");
            return;
        }
        self.plain_element(element);
    }

    /// An element the book writes as the page has it.
    fn plain_element(&mut self, element: ElementRef<'_>) {
        let name = element.value().name();
        if !KEPT.contains(&name) {
            return self.children(element);
        }
        let _ = write!(self.out, "<{name}");
        self.id(element.value().attr("id"));
        for attribute in ["class", "title", "lang", "start"] {
            if attribute == "start" && name != "ol" {
                continue;
            }
            if let Some(value) = element
                .value()
                .attr(attribute)
                .filter(|value| !value.is_empty())
            {
                let _ = write!(self.out, " {attribute}=\"{}\"", escape_attribute(value));
            }
        }
        if name == "span"
            && let Some(style) = element.value().attr("style").and_then(terminal_style)
        {
            let _ = write!(self.out, " style=\"{style}\"");
        }
        if VOID.contains(&name) {
            self.out.push_str("/>");
            return;
        }
        self.out.push('>');
        let outside = self.prose;
        self.prose = match name {
            "p" | "li" => true,
            "code" | "pre" | "kbd" | "samp" => false,
            _ => outside,
        };
        self.children(element);
        self.prose = outside;
        let _ = write!(self.out, "</{name}>");
    }

    /// Writes an id once: a book page with the same id twice is not valid.
    fn id(&mut self, id: Option<&str>) {
        let Some(id) = id.filter(|id| !id.is_empty() && !id.contains(char::is_whitespace)) else {
            return;
        };
        if self.used_ids.insert(id.to_owned()) {
            let _ = write!(self.out, " id=\"{}\"", escape_attribute(id));
        }
    }

    fn words(&mut self, text: &str) {
        if !self.prose {
            self.out.push_str(&escape_text(text));
            return;
        }
        self.words_with_figure_links(text);
    }

    /// Links "Figure 3" to the third captioned figure, as the site does.
    fn words_with_figure_links(&mut self, words: &str) {
        let mut rest = words;
        while let Some(at) = rest.find("Figure ") {
            let digits_from = at + "Figure ".len();
            let digits = rest[digits_from..]
                .bytes()
                .take_while(u8::is_ascii_digit)
                .count();
            let end = digits_from + digits;
            let number: usize = rest[digits_from..end].parse().unwrap_or(0);
            self.out.push_str(&escape_text(&rest[..at]));
            if (1..=self.figure_count).contains(&number) {
                let _ = write!(
                    self.out,
                    "<a href=\"#{}\">{}</a>",
                    figure_id(number),
                    &rest[at..end]
                );
            } else {
                self.out.push_str(&rest[at..end]);
            }
            rest = &rest[end..];
        }
        self.out.push_str(&escape_text(rest));
    }

    fn heading(&mut self, element: ElementRef<'_>) {
        let name = element.value().name();
        // The chapter's title is the only first-level heading.
        let name = if name == "h1" { "h2" } else { name };
        if name == "h2"
            && self.boxed == 0
            && let Some(id) = element
                .value()
                .attr("id")
                .filter(|id| !self.used_ids.contains(*id))
        {
            self.headings.push(Heading {
                id: id.to_owned(),
                text: plain_text(element),
            });
        }
        let _ = write!(self.out, "<{name}");
        self.id(element.value().attr("id"));
        self.out.push('>');
        self.children(element);
        let _ = write!(self.out, "</{name}>");
    }

    fn link(&mut self, element: ElementRef<'_>) {
        let target = element
            .value()
            .attr("href")
            .and_then(|href| self.target(href));
        let Some(target) = target else {
            return self.children(element);
        };
        let _ = write!(self.out, "<a href=\"{}\"", escape_attribute(&target));
        self.id(element.value().attr("id"));
        self.out.push('>');
        self.children(element);
        self.out.push_str("</a>");
    }

    /// Where a link of the page goes in the book: a place in this chapter, another chapter, or the site.
    fn target(&self, href: &str) -> Option<String> {
        if let Some(id) = href.strip_prefix('#') {
            return self.own_ids.contains(id).then(|| href.to_owned());
        }
        if href.starts_with('/') && !href.starts_with("//") {
            let (path, fragment) = href.split_once('#').unwrap_or((href, ""));
            let Some(place) = self.around.chapters.get(path) else {
                return Some(format!("{}{href}", self.around.site_url));
            };
            return Some(if place.ids.contains(fragment) {
                format!("{}#{fragment}", place.file)
            } else {
                place.file.clone()
            });
        }
        let outside = ["https://", "http://", "mailto:"]
            .iter()
            .any(|scheme| href.starts_with(scheme));
        (outside && !href.contains(char::is_whitespace)).then(|| href.to_owned())
    }

    fn task_box(&mut self, element: ElementRef<'_>) {
        if element.value().attr("type") == Some("checkbox") {
            self.out
                .push_str(if element.value().attr("checked").is_some() {
                    "☑ "
                } else {
                    "☐ "
                });
        }
    }

    // ── pictures ──

    fn add_asset(&mut self, extension: &str, media_type: &'static str, bytes: Vec<u8>) -> String {
        let path = format!(
            "images/{}-{:02}.{extension}",
            self.around.asset_prefix,
            self.assets.len() + 1
        );
        self.assets.push(Asset {
            path: path.clone(),
            media_type,
            bytes,
        });
        path
    }

    fn picture(&mut self, picture: Picture) {
        // A small drawing is not blown up to the width of a tablet's page.
        let widest = picture.width * 1.3;
        let alt = escape_attribute(&picture.alt);
        let path = self.add_asset("svg", "image/svg+xml", picture.svg.into_bytes());
        let _ = write!(
            self.out,
            "<img src=\"{path}\" alt=\"{alt}\" style=\"max-width: {widest:.0}px\"/>"
        );
    }

    /// Opens a figure and gives a captioned one its number.
    fn open_figure(&mut self, element: ElementRef<'_>, class: &str) -> Option<usize> {
        let number = is_numbered(element).then(|| {
            self.figures_written += 1;
            self.figures_written
        });
        self.out.push_str("<figure");
        match number {
            Some(number) => self.id(Some(&figure_id(number))),
            None => self.id(element.value().attr("id")),
        }
        if !class.is_empty() {
            let _ = write!(self.out, " class=\"{class}\"");
        }
        self.out.push('>');
        number
    }

    fn close_figure(&mut self, element: ElementRef<'_>, number: Option<usize>) {
        let caption = element
            .child_elements()
            .find(|child| child.value().name() == "figcaption");
        if let Some(caption) = caption {
            self.out.push_str("<figcaption>");
            if let Some(number) = number {
                let _ = write!(self.out, "<b>Figure {number}</b> · ");
            }
            self.children(caption);
            self.out.push_str("</figcaption>");
        }
        self.out.push_str("</figure>");
    }

    fn diagram(&mut self, element: ElementRef<'_>) {
        let number = self.open_figure(element, "");
        for svg in drawings_in(element) {
            if let Some(picture) = drawing::from_element(svg) {
                self.picture(picture);
            }
        }
        self.close_figure(element, number);
    }

    /// An SVG written straight into the page. The small icons of the site's own blocks are hidden from screen readers.
    fn loose_drawing(&mut self, svg: ElementRef<'_>) {
        if svg.value().attr("aria-hidden") == Some("true") {
            return;
        }
        if let Some(picture) = drawing::from_element(svg) {
            self.picture(picture);
        }
    }

    fn mermaid(&mut self, element: ElementRef<'_>) {
        let source: String = by_class(element, "mermaid")
            .flat_map(|pre| pre.text())
            .collect();
        self.out.push_str("<figure>");
        match notation::mermaid(&source) {
            Some(mut picture) => {
                picture.alt = format!("Chart: {}", chart_labels(&source));
                self.picture(picture);
            }
            None => {
                let _ = write!(self.out, "<pre>{}</pre>", escape_text(source.trim()));
                self.live_link("See the chart on the site", None);
            }
        }
        self.out.push_str("</figure>");
    }

    /// A formula inside a sentence, which the page marks and carries as its source.
    fn formula(&mut self, element: ElementRef<'_>) {
        let latex: String = element.text().collect();
        let display = element.value().attr("data-math-style") == Some("display");
        match notation::math(latex.trim(), display) {
            Some(mathml) => {
                self.has_math = true;
                self.out.push_str(&mathml);
            }
            None => {
                let _ = write!(self.out, "<code>{}</code>", escape_text(latex.trim()));
            }
        }
    }

    fn math_block(&mut self, element: ElementRef<'_>) {
        let latex: String = element.text().collect();
        let _ = match notation::math(latex.trim(), true) {
            Some(mathml) => {
                self.has_math = true;
                write!(self.out, "<div class=\"math\">{mathml}</div>")
            }
            None => write!(self.out, "<pre>{}</pre>", escape_text(latex.trim())),
        };
    }

    fn image(&mut self, element: ElementRef<'_>) {
        let alt = element.value().attr("alt").unwrap_or_default();
        let upload = element
            .value()
            .attr("src")
            .and_then(|src| src.strip_prefix("/uploads/"))
            .and_then(|name| self.around.uploads.get(name));
        match upload.and_then(|bytes| crate::photo::for_a_book(bytes)) {
            Some(photo) => {
                let path = self.add_asset(photo.extension, photo.media_type, photo.bytes);
                let _ = write!(
                    self.out,
                    "<img src=\"{path}\" alt=\"{}\"/>",
                    escape_attribute(alt)
                );
            }
            None if alt.is_empty() => {}
            None => {
                let _ = write!(self.out, "<i>[Picture: {}]</i>", escape_text(alt));
            }
        }
    }

    // ── figures that move or answer on the site ──

    /// The step player: every step under the last, each with its place and its words.
    fn steps(&mut self, element: ElementRef<'_>) {
        let told: Vec<ElementRef<'_>> = by_class(element, "pl-line").collect();
        let words = |line: ElementRef<'_>| -> String {
            line.child_elements()
                .filter(|part| part.value().name() == "span")
                .map(plain_text)
                .collect()
        };
        let own_drawings: Vec<ElementRef<'_>> = by_class(element, "pl-step").collect();
        // A `:::flow` with steps has one drawing for all of them, and each step lights some of its parts.
        let shared = if own_drawings.is_empty() {
            drawings_in(element).next()
        } else {
            None
        };
        let count = told.len();
        let number = self.open_figure(element, "steps");
        for (index, line) in told.iter().enumerate() {
            let caption = words(*line);
            let _ = write!(
                self.out,
                "<div class=\"step\"><p><b>Step {} of {count}</b> · {}</p>",
                index + 1,
                escape_text(&caption)
            );
            let picture = match (shared, own_drawings.get(index)) {
                (Some(svg), _) => {
                    let lights = line.value().attr("data-lights").unwrap_or_default();
                    let lit: Vec<&str> = lights.split_whitespace().collect();
                    drawing::from_element_lighting(svg, Some(&lit))
                }
                (None, Some(step)) => step
                    .child_elements()
                    .find(|child| child.value().name() == "svg")
                    .and_then(drawing::from_element),
                (None, None) => None,
            };
            if let Some(mut picture) = picture {
                if (shared.is_some() || picture.alt.starts_with("Diagram")) && !caption.is_empty() {
                    picture.alt = caption;
                }
                self.picture(picture);
            }
            self.out.push_str("</div>");
        }
        self.close_figure(element, number);
        let first = told.first().map(|line| words(*line));
        self.live_link("Play these steps on the site", first.as_deref());
    }

    fn chart(&mut self, element: ElementRef<'_>) {
        let number = self.open_figure(element, "");
        match figures::chart(element) {
            Some(picture) => self.picture(picture),
            None => by_class(element, "fig-table").for_each(|table| self.children(table)),
        }
        for gap in by_class(element, "chart-gap") {
            self.out.push_str("<p class=\"note\">");
            self.children(gap);
            self.out.push_str("</p>");
        }
        self.close_figure(element, number);
    }

    fn memory(&mut self, element: ElementRef<'_>) {
        let number = self.open_figure(element, "wide");
        for block in by_class(element, "mem-block") {
            if let Some(picture) = figures::memory(block) {
                self.out.push_str("<div class=\"step\">");
                self.picture(picture);
                self.out.push_str("</div>");
            }
        }
        for change in by_class(element, "mem-change") {
            self.out.push_str("<p class=\"note\">");
            self.children(change);
            self.out.push_str("</p>");
        }
        self.close_figure(element, number);
    }

    /// The sliders at the setting the article opens with, and what follows from it.
    fn explore(&mut self, element: ElementRef<'_>) {
        let caption: String = element
            .child_elements()
            .filter(|child| child.value().name() == "figcaption")
            .map(plain_text)
            .collect();
        let number = self.open_figure(element, "");
        self.out.push_str("<ul>");
        for row in by_class(element, "ex-row") {
            let slider = by_class(row, "k-rng").next();
            let limit = |name| {
                slider
                    .and_then(|slider| slider.value().attr(name))
                    .unwrap_or_default()
            };
            let _ = write!(
                self.out,
                "<li>{}: <b>{}</b> <small>(from {} to {})</small></li>",
                escape_text(&text_of(row, "ex-label")),
                escape_text(&text_of(row, "ex-value")),
                escape_text(limit("aria-valuemin")),
                escape_text(limit("aria-valuemax")),
            );
        }
        self.out.push_str("</ul>");
        if let Some(row) = by_class(element, "ex-dots").next()
            && let Some(picture) = figures::dots(row, by_class(element, "ex-key").next())
        {
            self.picture(picture);
        }
        let said = by_class(element, "ex-out")
            .flat_map(|out| out.child_elements())
            .filter(|line| line.value().attr("hidden").is_none());
        for line in said {
            let _ = write!(
                self.out,
                "<p class=\"note\">{}</p>",
                escape_text(&plain_text(line))
            );
        }
        self.close_figure(element, number);
        self.live_link("Move the sliders on the site", Some(&caption));
    }

    /// A toy runs only in a browser: its words, and where to try it.
    fn toy(&mut self, element: ElementRef<'_>) {
        let title: String = by_class(element, "toy-t").map(plain_text).collect();
        let _ = write!(
            self.out,
            "<div class=\"callout\"><p class=\"head\">{}</p>",
            escape_text(&title)
        );
        let words = by_class(element, "toy-off")
            .flat_map(|words| words.child_elements())
            .filter(|part| part.value().attr("class") != Some("toy-t"));
        for part in words {
            self.element(part);
        }
        self.live_link("Try it on the site", Some(&title));
        self.out.push_str("</div>");
    }

    fn trace(&mut self, element: ElementRef<'_>) {
        let caption: String = element
            .child_elements()
            .filter(|child| child.value().name() == "figcaption")
            .map(plain_text)
            .collect();
        let _ = write!(
            self.out,
            "<div class=\"callout\"><p class=\"head\">{}</p>",
            escape_text(&caption)
        );
        self.live_link("Replay this recorded run on the site", Some(&caption));
        self.out.push_str("</div>");
    }

    /// A link card, or a video, which a book cannot play: the title as a link to where `link` goes, then its other words.
    fn linked(&mut self, element: ElementRef<'_>, link: ElementRef<'_>) {
        let words = |names: &[&str]| -> Vec<String> {
            element
                .descendent_elements()
                .filter(|part| names.contains(&part.value().name()))
                .map(plain_text)
                .collect()
        };
        let title = escape_text(&words(&["b"]).concat());
        let address = link.value().attr("href").unwrap_or_default();
        let _ = write!(
            self.out,
            "<div class=\"item\"><p class=\"head\"><a href=\"{}\">{title}</a></p>",
            escape_attribute(address)
        );
        for line in words(&["span", "small"]) {
            let _ = write!(self.out, "<p>{}</p>", escape_text(&line));
        }
        self.out.push_str("</div>");
    }

    /// A code project: its walkthrough, then every file in full.
    fn project(&mut self, element: ElementRef<'_>) {
        let title = element.value().attr("data-title").unwrap_or("Code project");
        self.out.push_str("<section class=\"project\"");
        self.id(element.value().attr("id"));
        let _ = write!(self.out, "><p class=\"tab-h\">{}</p>", escape_text(title));
        let steps: Vec<ElementRef<'_>> = by_class(element, "cp-steps")
            .flat_map(|list| list.child_elements())
            .collect();
        if !steps.is_empty() {
            self.out.push_str("<ol>");
            for step in steps {
                self.out.push_str("<li>");
                self.children(step);
                if let Some(place) = step
                    .value()
                    .attr("data-where")
                    .filter(|place| !place.is_empty())
                {
                    let (file, lines) = place.split_once(" · ").unwrap_or((place, ""));
                    let lines = if lines.is_empty() {
                        String::new()
                    } else {
                        format!(", line {lines}")
                    };
                    let _ = write!(
                        self.out,
                        " <small>({}{})</small>",
                        escape_text(file),
                        escape_text(&lines)
                    );
                }
                self.out.push_str("</li>");
            }
            self.out.push_str("</ol>");
        }
        for file in by_class(element, "cp-file") {
            let path = file.value().attr("data-path").unwrap_or_default();
            self.code(path, "", by_class(file, "cp-code").next());
        }
        self.out.push_str("</section>");
        self.live_link("Open this project on the site", Some(title));
    }

    fn code_block(&mut self, element: ElementRef<'_>) {
        let file = text_of(element, "fn");
        let language = text_of(element, "lang");
        let language = if file.is_empty() {
            language
        } else {
            String::new()
        };
        let pre = element
            .child_elements()
            .find(|child| child.value().name() == "pre");
        self.code(&file, &language, pre);
        if has_class(element, "runnable") {
            self.live_link("Run this code on the site", None);
        }
    }

    fn code(&mut self, file: &str, language: &str, pre: Option<ElementRef<'_>>) {
        self.out.push_str("<figure class=\"code\">");
        if !file.is_empty() {
            let _ = write!(
                self.out,
                "<p class=\"code-h\"><code>{}</code></p>",
                escape_text(file)
            );
        } else if !matches!(language, "" | "text" | "plain" | "plaintext") {
            let _ = write!(
                self.out,
                "<p class=\"code-h label\">{}</p>",
                escape_text(language)
            );
        }
        let lined_up = pre.is_some_and(|pre| pre.text().any(is_drawn_in_text));
        self.out.push_str(if lined_up {
            "<pre class=\"lined-up\">"
        } else {
            "<pre>"
        });
        let outside = std::mem::take(&mut self.prose);
        for line in pre.into_iter().flat_map(|pre| pre.child_elements()) {
            let Some(text) = by_class(line, "tx").next() else {
                self.element(line);
                continue;
            };
            let mark = ["add", "del", "hl", "foc"]
                .into_iter()
                .find(|mark| has_class(line, mark));
            let marked = mark.map(|mark| format!(" {mark}")).unwrap_or_default();
            let _ = write!(
                self.out,
                "<span class=\"ln in{}{marked}\">",
                hanging_indent(text)
            );
            match mark {
                Some("add") => self.out.push_str("+ "),
                Some("del") => self.out.push_str("− "),
                _ => {}
            }
            self.tokens(text);
            self.out.push_str("</span>");
        }
        self.prose = outside;
        self.out.push_str("</pre></figure>");
    }

    fn tokens(&mut self, text: ElementRef<'_>) {
        for child in text.children() {
            match child.value() {
                Node::Text(words) => self.out.push_str(&escape_text(words)),
                Node::Element(token) => {
                    let Some(element) = ElementRef::wrap(child) else {
                        continue;
                    };
                    let class = token.classes().find(|class| class.starts_with("k-"));
                    let style = token.attr("style").and_then(terminal_style);
                    let _ = match (class, style) {
                        // Apple Books turns text white on a dark page unless an element asks to keep its colour.
                        (Some(class), _) => write!(
                            self.out,
                            "<span class=\"{class} ibooks-dark-theme-use-custom-text-color\">"
                        ),
                        (None, Some(style)) => write!(self.out, "<span style=\"{style}\">"),
                        (None, None) => write!(self.out, "<span>"),
                    };
                    self.tokens(element);
                    self.out.push_str("</span>");
                }
                _ => {}
            }
        }
    }

    // ── what the page folds away ──

    fn tabs(&mut self, element: ElementRef<'_>) {
        self.boxed += 1;
        // Side by side, a tab shows its own label: a line of its own, or the name of its code.
        let labelled = has_class(element, "abreast");
        for panel in element
            .child_elements()
            .filter(|child| has_class(*child, "tab-panel"))
        {
            self.out.push_str("<div class=\"tab\">");
            if !labelled {
                let label = panel.value().attr("aria-label").unwrap_or_default();
                let _ = write!(self.out, "<p class=\"tab-h\">{}</p>", escape_text(label));
            }
            self.children(panel);
            self.out.push_str("</div>");
        }
        self.boxed -= 1;
    }

    /// `:::steps`: the reader's own list numbers, with each title as the head of what is under it.
    fn instructions(&mut self, element: ElementRef<'_>) {
        self.out.push_str("<ol class=\"steps\">");
        let steps = element
            .child_elements()
            .filter(|child| child.value().name() == "ol")
            .flat_map(|list| list.child_elements());
        for step in steps {
            self.out.push_str("<li>");
            for part in step.child_elements() {
                if part.value().name() == "h4" {
                    self.out.push_str("<p class=\"head\">");
                    self.children(part);
                    self.out.push_str("</p>");
                } else if has_class(part, "step-b") {
                    self.children(part);
                }
            }
            self.out.push_str("</li>");
        }
        self.out.push_str("</ol>");
    }

    fn fold(&mut self, element: ElementRef<'_>) {
        self.boxed += 1;
        self.out.push_str("<div class=\"fold\">");
        for child in element.children() {
            let Some(child) = ElementRef::wrap(child) else {
                if let Node::Text(text) = child.value() {
                    self.words(text);
                }
                continue;
            };
            if child.value().name() != "summary" {
                self.element(child);
                continue;
            }
            if !has_class(child, "phase-header") {
                self.out.push_str("<p class=\"head\">");
                self.children(child);
                self.out.push_str("</p>");
                continue;
            }
            let (number, title, sub) = (
                text_of(child, "phase-num"),
                text_of(child, "phase-title"),
                text_of(child, "phase-sub"),
            );
            let _ = write!(
                self.out,
                "<p class=\"head\">{} · {}</p>",
                escape_text(&number),
                escape_text(&title)
            );
            if !sub.is_empty() {
                let _ = write!(self.out, "<p class=\"sub\">{}</p>", escape_text(&sub));
            }
        }
        self.out.push_str("</div>");
        self.boxed -= 1;
    }

    // ── boxes and lists ──

    fn callout(&mut self, element: ElementRef<'_>) {
        self.boxed += 1;
        let tone = element
            .value()
            .classes()
            .find_map(|class| class.strip_prefix("callout-"))
            .unwrap_or("note");
        let title = text_of(element, "ctitle");
        let title = if title.is_empty() {
            tone_word(tone).to_owned()
        } else {
            title
        };
        let _ = write!(
            self.out,
            "<div class=\"callout callout-{tone}\"><p class=\"head\">{}</p>",
            escape_text(&title)
        );
        for child in element
            .child_elements()
            .filter(|child| !has_class(*child, "ctitle"))
        {
            self.element(child);
        }
        self.out.push_str("</div>");
        self.boxed -= 1;
    }

    fn aside(&mut self, element: ElementRef<'_>) {
        self.boxed += 1;
        let _ = write!(
            self.out,
            "<div class=\"aside\"><p class=\"head\">{} {}</p>",
            escape_text(&text_of(element, "avatar")),
            escape_text(&text_of(element, "who")),
        );
        if let Some(said) = by_class(element, "say").next() {
            self.children(said);
        }
        self.out.push_str("</div>");
        self.boxed -= 1;
    }

    /// One of a group of cards: its small label, its name, then the rest of it.
    fn item(&mut self, element: ElementRef<'_>, title: &'static str, beside: &'static str) {
        self.boxed += 1;
        self.out.push_str("<div class=\"item\">");
        if !beside.is_empty() {
            let small = text_of(element, beside);
            if !small.is_empty() {
                let _ = write!(self.out, "<p class=\"label\">{}</p>", escape_text(&small));
            }
        }
        if let Some(name) = by_class(element, title).next() {
            self.out.push_str("<p class=\"head\">");
            self.children(name);
            self.out.push_str("</p>");
        }
        self.item_rest(element, title, beside);
        self.out.push_str("</div>");
        self.boxed -= 1;
    }

    fn item_rest(&mut self, element: ElementRef<'_>, title: &str, beside: &str) {
        for part in element.child_elements() {
            let is_named = |class: &str| !class.is_empty() && has_class(part, class);
            if is_named(title) || is_named(beside) {
                continue;
            }
            let holds_named = part.descendent_elements().any(|inner| {
                has_class(inner, title) || (!beside.is_empty() && has_class(inner, beside))
            });
            if holds_named {
                self.item_rest(part, title, beside);
            } else if part.value().name() == "div"
                && !part
                    .child_elements()
                    .any(|child| matches!(child.value().name(), "p" | "div"))
                && !CHIP_ROWS.iter().any(|class| has_class(part, class))
            {
                if !plain_text(part).is_empty() {
                    self.out.push_str("<p>");
                    self.children(part);
                    self.out.push_str("</p>");
                }
            } else {
                self.element(part);
            }
        }
    }

    fn chips(&mut self, element: ElementRef<'_>, _class: &str) {
        let mut chips = element.child_elements().peekable();
        if chips.peek().is_none() {
            return;
        }
        self.out.push_str("<p class=\"chips\">");
        while let Some(chip) = chips.next() {
            self.children(chip);
            if chips.peek().is_some() {
                self.out.push_str(" · ");
            }
        }
        self.out.push_str("</p>");
    }

    fn progress(&mut self, element: ElementRef<'_>) {
        let _ = write!(
            self.out,
            "<p>{}: <b>{}</b></p>",
            escape_text(&text_of(element, "npi-label")),
            escape_text(&text_of(element, "npi-pct"))
        );
    }

    // ── tables ──

    fn table(&mut self, element: ElementRef<'_>) {
        /// Columns a phone's page still holds side by side.
        const NARROW_COLUMNS: usize = 3;
        let rows = |section: &'static str| {
            element
                .descendent_elements()
                .filter(move |row| row.value().name() == "tr")
                .filter(move |row| {
                    row.ancestors()
                        .filter_map(ElementRef::wrap)
                        .any(|a| a.value().name() == section)
                })
        };
        let labels: Vec<String> = rows("thead")
            .next()
            .map(|row| row.child_elements().map(plain_text).collect())
            .unwrap_or_default();
        self.out.push_str(if labels.len() > NARROW_COLUMNS {
            "<table class=\"many\">"
        } else {
            "<table>"
        });
        for caption in element
            .child_elements()
            .filter(|child| child.value().name() == "caption")
        {
            self.out.push_str("<caption>");
            self.children(caption);
            self.out.push_str("</caption>");
        }
        for section in ["thead", "tbody"] {
            let mut rows = rows(section).peekable();
            if rows.peek().is_none() {
                continue;
            }
            let _ = write!(self.out, "<{section}>");
            for row in rows {
                self.out.push_str("<tr>");
                for (column, cell) in row.child_elements().enumerate() {
                    let label = (section == "tbody" && column > 0)
                        .then(|| labels.get(column))
                        .flatten();
                    self.cell(cell, label);
                }
                self.out.push_str("</tr>");
            }
            let _ = write!(self.out, "</{section}>");
        }
        self.out.push_str("</table>");
    }

    fn cell(&mut self, cell: ElementRef<'_>, label: Option<&String>) {
        let name = if cell.value().name() == "th" {
            "th"
        } else {
            "td"
        };
        let _ = write!(self.out, "<{name}");
        if let Some(align @ ("right" | "center")) = cell.value().attr("align") {
            let _ = write!(self.out, " class=\"{align}\"");
        }
        for attribute in ["colspan", "rowspan", "scope"] {
            let value = cell
                .value()
                .attr(attribute)
                .filter(|value| !value.is_empty());
            if let Some(value) = value.filter(|_| attribute != "scope" || name == "th") {
                let _ = write!(self.out, " {attribute}=\"{}\"", escape_attribute(value));
            }
        }
        if let Some(label) = label.filter(|label| name == "td" && !label.is_empty()) {
            let _ = write!(self.out, " data-label=\"{}\"", escape_attribute(label));
        }
        self.out.push('>');
        let outside = std::mem::replace(&mut self.prose, false);
        self.children(cell);
        self.prose = outside;
        let _ = write!(self.out, "</{name}>");
    }

    // ── footnotes ──

    fn footnote_mark(&mut self, element: ElementRef<'_>) {
        let Some(link) = element
            .child_elements()
            .find(|child| child.value().name() == "a")
        else {
            return;
        };
        let note = link.value().attr("href").filter(|href| {
            href.strip_prefix('#')
                .is_some_and(|id| self.own_ids.contains(id))
        });
        let Some(note) = note else { return };
        let _ = write!(
            self.out,
            "<sup><a epub:type=\"noteref\" role=\"doc-noteref\" href=\"{}\"",
            escape_attribute(note)
        );
        self.id(link.value().attr("id"));
        let _ = write!(self.out, ">{}</a></sup>", escape_text(&plain_text(link)));
    }

    /// Notes as asides: the reader's app shows one in place when its number is tapped.
    fn footnotes(&mut self, element: ElementRef<'_>) {
        self.out.push_str("<section class=\"footnotes\" epub:type=\"footnotes\" role=\"doc-endnotes\"><h2>Notes</h2>");
        let notes = element
            .descendent_elements()
            .filter(|note| note.value().name() == "li" && note.value().attr("id").is_some());
        for (index, note) in notes.enumerate() {
            self.out
                .push_str("<aside epub:type=\"footnote\" role=\"doc-footnote\"");
            self.id(note.value().attr("id"));
            let _ = write!(self.out, "><p class=\"label\">Note {}</p>", index + 1);
            self.children(note);
            self.out.push_str("</aside>");
        }
        self.out.push_str("</section>");
    }

    /// A line under a figure that does more on the site, opening it there: at the last heading, and at the figure's own words in
    /// browsers that can find them.
    fn live_link(&mut self, label: &str, words: Option<&str>) {
        let mut target = format!("{}{}", self.around.site_url, self.around.path);
        let section = self
            .headings
            .last()
            .map(|heading| heading.id.as_str())
            .unwrap_or_default();
        let words = words.map(str::trim).filter(|words| !words.is_empty());
        if words.is_some() || !section.is_empty() {
            target.push('#');
            target.push_str(section);
        }
        if let Some(words) = words {
            target.push_str(":~:text=");
            target.push_str(&percent_encoded(words));
        }
        let _ = write!(
            self.out,
            "<p class=\"live\"><a href=\"{}\">{} ↗</a></p>",
            escape_attribute(&target),
            escape_text(label)
        );
    }
}

/// Whether a line belongs to a table or a drawing made of characters, which wrapping would take apart.
fn is_drawn_in_text(line: &str) -> bool {
    line.contains("--+--") || line.contains(['─', '│', '└', '┌'])
}

/// How many steps of two spaces a line of code is set in, up to the most the style sheet knows: a long line goes on under
/// its own first word instead of at the edge.
fn hanging_indent(line: ElementRef<'_>) -> usize {
    const MOST: usize = 6;
    let spaces = line
        .text()
        .flat_map(str::chars)
        .take_while(|ch| *ch == ' ')
        .count();
    (spaces / 2).min(MOST)
}

/// The drawings of a figure, without the icons of its buttons. A `:::flow` laid out twice, for a wide and a narrow column, gives
/// the narrow one: a book is read on a phone more often than not.
pub(crate) fn drawings_in(figure: ElementRef<'_>) -> impl Iterator<Item = ElementRef<'_>> {
    let has_narrow = by_class(figure, "flow-tall").next().is_some();
    let for_wide = move |svg: ElementRef<'_>| {
        let strip = svg.parent().and_then(ElementRef::wrap);
        has_narrow && strip.is_some_and(|strip| has_class(strip, "flow-wide"))
    };
    figure.descendent_elements().filter(move |child| {
        child.value().name() == "svg"
            && child.value().attr("aria-hidden") != Some("true")
            && !inside_a_drawing(*child)
            && !for_wide(*child)
    })
}

fn inside_a_drawing(svg: ElementRef<'_>) -> bool {
    svg.ancestors()
        .filter_map(ElementRef::wrap)
        .any(|ancestor| ancestor.value().name() == "svg")
}

fn tone_word(tone: &str) -> &'static str {
    match tone {
        "tip" => "Tip",
        "info" => "Info",
        "warn" => "Watch out",
        "danger" => "Danger",
        "success" => "Done",
        _ => "Note",
    }
}

/// Colour, weight and underline of captured terminal output; any other style stays behind.
fn terminal_style(style: &str) -> Option<String> {
    let kept: Vec<String> = style
        .split(';')
        .filter_map(|declaration| {
            let (property, value) = declaration.split_once(':')?;
            let value = match (property.trim(), value.trim()) {
                ("color", value) => terminal_colour(value).to_owned(),
                ("font-weight" | "font-style" | "text-decoration" | "opacity", value) => {
                    value.to_owned()
                }
                _ => return None,
            };
            Some(format!("{}: {}", property.trim(), escape_attribute(&value)))
        })
        .collect();
    (!kept.is_empty()).then(|| kept.join("; "))
}

/// A terminal colour that reads on a white and on a black page.
fn terminal_colour(value: &str) -> &'static str {
    const COLOURS: [(&str, &str); 7] = [
        ("red", "#cc4b3c"),
        ("green", "#1f8a5b"),
        ("yellow", "#a5702a"),
        ("blue", "#2f7dc4"),
        ("magenta", "#8d63d2"),
        ("cyan", "#22858f"),
        ("white", "inherit"),
    ];
    COLOURS
        .iter()
        .find(|(name, _)| value.contains(name))
        .map_or("inherit", |(_, colour)| colour)
}

/// The words of a Mermaid chart, for its spoken alternative.
fn chart_labels(source: &str) -> String {
    const MOST: usize = 240;
    let words: Vec<&str> = source
        .lines()
        .skip(1)
        .flat_map(|line| line.split(['[', ']', '(', ')', '{', '}', '|', '"', ':', ';']))
        .map(str::trim)
        .filter(|part| part.contains(' ') && !part.contains("--") && !part.contains(">>"))
        .collect();
    let mut said = words.join(", ");
    if let Some((cut, _)) = said.char_indices().nth(MOST) {
        said.truncate(cut);
        said.push('…');
    }
    said
}

/// Percent-encoding for a text fragment, where `-`, `,` and `&` have a meaning of their own.
fn percent_encoded(text: &str) -> String {
    text.bytes()
        .map(|byte| match byte {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'.' | b'_' | b'~' => {
                char::from(byte).to_string()
            }
            other => format!("%{other:02X}"),
        })
        .collect()
}
