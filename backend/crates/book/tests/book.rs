//! Whole books, read back the way a reader's app reads them.

use std::collections::{HashMap, HashSet};
use std::io::{Cursor, Read as _};

use book::{Book, Chapter, Kind, build};
use render::catalogue::DIRECTIVES;
use render::{MarkdownRenderer, NoLinkTargets, Renderer as _};
use roxmltree::{Document, ParsingOptions};
use time::macros::datetime;

/// The files of a book by path.
struct Opened(HashMap<String, Vec<u8>>);

impl Opened {
    fn new(bytes: &[u8]) -> Self {
        let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).expect("a zip file");
        let files = (0..zip.len())
            .map(|index| {
                let mut file = zip.by_index(index).expect("an entry");
                let mut bytes = Vec::new();
                file.read_to_end(&mut bytes).expect("its bytes");
                (file.name().expect("a name").into_owned(), bytes)
            })
            .collect();
        Self(files)
    }

    fn text(&self, path: &str) -> &str {
        std::str::from_utf8(&self.0[&format!("OEBPS/{path}")]).expect("text")
    }

    fn chapter(&self, number: usize) -> &str {
        self.text(&format!("chapter-{number:02}.xhtml"))
    }
}

fn parsed(xhtml: &str) -> Document<'_> {
    let options = ParsingOptions {
        allow_dtd: true,
        ..ParsingOptions::default()
    };
    Document::parse_with_options(xhtml, options)
        .unwrap_or_else(|error| panic!("{error} in {xhtml}"))
}

fn html(markdown: &str) -> String {
    MarkdownRenderer::new()
        .render(markdown, &NoLinkTargets)
        .html
}

fn chapter(path: &str, body_html: &str) -> Chapter {
    Chapter {
        title: "A part".into(),
        summary: String::new(),
        path: path.into(),
        body_html: body_html.into(),
        reading_minutes: 3,
        sources: Vec::new(),
    }
}

fn series(chapters: Vec<Chapter>) -> Book {
    Book {
        kind: Kind::Series,
        identifier: "urn:test:series".into(),
        title: "Queues & <locks>".into(),
        description: "What waits for what.".into(),
        author: "Ada".into(),
        site_url: "https://blog.test".into(),
        path: "/series/queues".into(),
        published: None,
        modified: datetime!(2026-12-01 10:00 UTC),
        subjects: vec!["Systems".into()],
        collection: None,
        accent: "#f0a468".into(),
        chapters,
        uploads: HashMap::new(),
    }
}

#[test]
fn every_block_becomes_a_page_with_no_controls_and_no_broken_references() {
    let bodies: Vec<String> = DIRECTIVES
        .iter()
        .map(|directive| html(directive.example))
        .collect();
    let paths: Vec<String> = DIRECTIVES
        .iter()
        .map(|directive| format!("/writing/{}", directive.name))
        .collect();
    let chapters = paths
        .iter()
        .zip(&bodies)
        .map(|(path, body)| chapter(path, body))
        .collect();
    let opened = Opened::new(&build(&series(chapters)).expect("a book"));

    for (index, directive) in DIRECTIVES.iter().enumerate() {
        let name = directive.name;
        let page = parsed(opened.chapter(index + 1));
        let ids: Vec<&str> = page
            .descendants()
            .filter_map(|node| node.attribute("id"))
            .collect();
        assert_eq!(
            ids.len(),
            ids.iter().collect::<HashSet<_>>().len(),
            ":::{name} repeats an id"
        );
        for node in page.descendants().filter(|node| node.is_element()) {
            let tag = node.tag_name().name();
            assert!(
                !["button", "input", "script", "svg", "select", "iframe"].contains(&tag),
                ":::{name} keeps a <{tag}>"
            );
            if let Some(file) = node.attribute("src") {
                assert!(
                    opened.0.contains_key(&format!("OEBPS/{file}")),
                    ":::{name} shows a missing {file}"
                );
                assert!(
                    node.attribute("alt").is_some_and(|alt| !alt.is_empty()),
                    ":::{name} has a silent picture"
                );
            }
            if let Some(id) = node
                .attribute("href")
                .and_then(|href| href.strip_prefix('#'))
            {
                assert!(ids.contains(&id), ":::{name} links to a missing #{id}");
            }
        }
        let words: String = page
            .descendants()
            .filter(|node| node.is_text())
            .filter_map(|node| node.text())
            .collect();
        for control in ["Copy", "Play all", "Next", "Reset", "Open larger"] {
            assert!(!words.contains(control), ":::{name} still says {control:?}");
        }
    }
    for part in [
        "content.opf",
        "nav.xhtml",
        "toc.ncx",
        "title.xhtml",
        "cover.xhtml",
    ] {
        parsed(opened.text(part));
    }
}

#[test]
fn a_link_card_and_a_video_are_their_title_as_a_link_and_their_words() {
    let body = html(
        ":::link-card \"https://youtu.be/dQw4w9WgXcQ\" \"Splits, drawn\"\nA channel\n:::\n\n:::link-card \"https://example.com/btree\" \"B-trees\"\nHow pages split.\n:::",
    );
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    let page = opened.chapter(1);
    for expected in [
        r#"<a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">Splits, drawn</a></p><p>A channel · YouTube</p>"#,
        r#"<a href="https://example.com/btree">B-trees</a></p><p>How pages split.</p><p>example.com</p>"#,
    ] {
        assert!(page.contains(expected), "{page}");
    }
}

#[test]
fn tabs_side_by_side_follow_each_other_each_under_its_label_once() {
    let body = html(
        ":::tabs side-by-side\n:::tab \"Before\"\n```rust\nold();\nsame();\n```\n:::\n:::tab \"After\"\nJust words.\n:::\n:::",
    );
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    let page = opened.chapter(1);
    for label in ["Before", "After"] {
        assert_eq!(page.matches(label).count(), 1, "{page}");
    }
    assert!(page.contains("<p class=\"tab-h\">After</p>"), "{page}");
    assert!(page.find("same()") < page.find("Just words."));
}

#[test]
fn an_animation_becomes_its_steps_in_order_and_a_link_to_the_live_one() {
    let steps = DIRECTIVES
        .iter()
        .find(|directive| directive.example.contains(":::step"))
        .expect("the step player");
    let body = html(&format!("## How it fills\n\n{}", steps.example));
    let opened =
        Opened::new(&build(&series(vec![chapter("/writing/queue", &body)])).expect("a book"));
    let page = opened.chapter(1);
    let first = page.find("Step 1 of 2").expect("the first step");
    let second = page.find("Step 2 of 2").expect("the second step");
    assert!(first < second);
    assert_eq!(page.matches("<img").count(), 2);
    assert!(
        page.contains("https://blog.test/writing/queue#how-it-fills"),
        "{page}"
    );
}

#[test]
fn boxes_and_arrows_with_a_layout_for_phones_are_drawn_once() {
    let body = html(
        ":::flow \"How it goes\"\n@about One after another.\nfirst: The first service\nsecond: The second service\n\
         third: The third service\nfirst -> second: push\nsecond -> third: take\n:::\n",
    );
    assert!(
        body.contains("flow-tall"),
        "the drawing is wide enough to have two layouts"
    );
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    assert_eq!(opened.chapter(1).matches("<img").count(), 1);
}

#[test]
fn a_chart_styled_by_a_sheet_keeps_its_colours() {
    let loops = ":::mermaid\ngraph TD\n  A[Read] --> B[Check]\n  B --> A\n  B --> C[Write]\n  C --> C\n:::\n";
    let body = html(loops);
    assert!(
        body.contains("<style"),
        "Mermaid's own style sheet draws it"
    );
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    let (_, drawing) = opened
        .0
        .iter()
        .find(|(path, _)| path.ends_with(".svg") && !path.contains("cover"))
        .expect("the drawing");
    let drawing = std::str::from_utf8(drawing).expect("text");
    let white_boxes = drawing
        .matches(r##"fill="#ffffff" stroke="#c3c9d1""##)
        .count();
    assert_eq!(white_boxes, 3, "{drawing}");
}

#[test]
fn a_drawing_that_follows_the_text_is_drawn_once_above_its_paragraphs() {
    let body = html(
        ":::flow \"How it goes\" follow\n@about One after another.\nfirst: The first\nsecond: The second\nfirst -> second: a\n\
         @step first: It **starts** here.\n@step second, first -> second: The second takes over.\n:::\n",
    );
    assert!(body.contains("al-step"), "the drawing follows its text");
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    let page = opened.chapter(1);
    assert_eq!(page.matches("<img").count(), 1);
    let drawing = page.find("<img").expect("the drawing");
    let first = page
        .find("It <strong>starts</strong> here.")
        .expect("the first paragraph");
    let second = page
        .find("The second takes over.")
        .expect("the second paragraph");
    assert!(drawing < first && first < second);
    assert!(!page.contains("Step 1 of 2"));
}

#[test]
fn steps_are_a_numbered_list_with_a_bold_title_over_what_each_holds() {
    let body = html(
        ":::steps\n:::step \"Make a `queue`\"\nThree rows do.\n\n```sql\nSELECT 1;\n```\n:::\n:::step \"Clean up\"\n:::\n:::\n",
    );
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    let page = opened.chapter(1);
    assert!(page.contains(
        "<ol class=\"steps\"><li><p class=\"head\">Make a <code>queue</code></p><p>Three rows do.</p>"
    ));
    assert!(page.contains("SELECT"));
    assert!(page.contains("<li><p class=\"head\">Clean up</p></li></ol>"));
    assert!(!page.contains("2 steps"));
}

#[test]
fn a_toy_is_its_title_its_words_and_a_link_to_the_working_one() {
    let body = html(
        ":::toy \"Two workers\"\nPress **Finish** and watch.\n\n```html\n<button>Finish</button>\n<script>go()</script>\n```\n:::\n",
    );
    let opened =
        Opened::new(&build(&series(vec![chapter("/writing/toy", &body)])).expect("a book"));
    let page = opened.chapter(1);

    assert!(
        page.contains(
            "<p class=\"head\">Two workers</p><p>Press <strong>Finish</strong> and watch.</p>"
        ),
        "{page}"
    );
    assert!(page.contains("Try it on the site"));
    assert!(!page.contains("go()") && !page.contains("<button"));
}

#[test]
fn a_drawing_that_plays_is_drawn_once_for_each_step_with_the_other_parts_faint() {
    let body = html(
        ":::flow \"How it goes\"\n@about One after another.\nfirst: The first\nsecond: The second\nfirst -> second: a\n\
         @step first: It starts here.\n@step second, first -> second: The second takes over.\n:::\n",
    );
    assert!(body.contains("data-lights"), "the steps share one drawing");
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    let page = opened.chapter(1);
    assert_eq!(page.matches("<img").count(), 2);
    let first = page
        .find("Step 1 of 2</b> · It starts here.")
        .expect("the first step");
    let second = page
        .find("Step 2 of 2</b> · The second takes over.")
        .expect("the second step");
    assert!(first < second);
    assert!(page.contains("<b>Figure 1</b> · How it goes"));
    assert!(page.contains("Play these steps on the site"));
    let steps: Vec<usize> = page
        .split("<img src=\"")
        .skip(1)
        .map(|rest| opened.text(&rest[..rest.find('"').expect("an end")]))
        .map(|svg| svg.matches("opacity=\"0.3\"").count())
        .collect();
    assert_eq!(
        steps,
        [2, 1],
        "a step leaves faint what it does not speak of"
    );
}

#[test]
fn tabs_and_folded_parts_are_laid_out_in_full() {
    let opened = {
        let body = html(
            "::::tabs\n:::tab{title=\"Threads\"}\nOne each.\n:::\n:::tab{title=\"Tasks\"}\nMany on one.\n:::\n::::\n\n\
             :::details{title=\"Why\"}\nBecause it waits.\n:::\n",
        );
        Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"))
    };
    let page = opened.chapter(1);
    for words in [
        "Threads",
        "One each.",
        "Tasks",
        "Many on one.",
        "Why",
        "Because it waits.",
    ] {
        assert!(page.contains(words), "{words} is missing from {page}");
    }
}

#[test]
fn links_go_to_the_chapter_when_the_book_has_it_and_to_the_site_when_not() {
    let first = "<p><a href=\"/writing/b#ending\">b</a> <a href=\"/writing/b#gone\">b2</a> \
                 <a href=\"/writing/z\">z</a> <a href=\"#nowhere\">n</a> <a href=\"javascript:x()\">j</a></p>";
    let second = "<h2 id=\"ending\">Ending</h2>";
    let opened = Opened::new(
        &build(&series(vec![
            chapter("/writing/a", first),
            chapter("/writing/b", second),
        ]))
        .expect("a book"),
    );
    let page = opened.chapter(1);
    assert!(page.contains("href=\"chapter-02.xhtml#ending\">b<"));
    assert!(page.contains("href=\"chapter-02.xhtml\">b2<"));
    assert!(page.contains("href=\"https://blog.test/writing/z\">z<"));
    assert!(
        page.contains(" n j</p>"),
        "a link with nowhere to go keeps only its words: {page}"
    );
}

#[test]
fn the_same_posts_always_make_the_same_file() {
    let body = html("## One\n\nText with $x^2$.\n");
    let make = || build(&series(vec![chapter("/writing/a", &body)])).expect("a book");
    assert!(make() == make());
}

#[test]
fn a_formula_in_a_sentence_is_set_and_a_price_is_not() {
    let body = html("Cost $x^2$ and $$y$$, for $5 or $10.\n");
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    let page = opened.chapter(1);
    assert_eq!(page.matches("<math").count(), 2, "{page}");
    assert!(
        page.contains("alttext=\"x^2\"") && page.contains("$5 or $10."),
        "{page}"
    );
}

#[test]
fn an_article_opens_on_its_own_title_and_lists_its_sections() {
    let body = html("## First\n\nText.\n\n## Second\n\nMore.\n");
    let book = Book {
        kind: Kind::Article,
        ..series(vec![chapter("/writing/a", &body)])
    };
    let opened = Opened::new(&build(&book).expect("a book"));
    assert!(!opened.0.contains_key("OEBPS/title.xhtml"));
    let contents = opened.text("nav.xhtml");
    assert!(
        contents.contains("chapter-01.xhtml#first\">First")
            && contents.contains("#second\">Second")
    );
}

#[test]
fn a_drawing_with_a_layout_for_phones_is_drawn_once_in_every_step() {
    let step = ":::step \"Here\"\n<svg viewBox=\"0 0 640 90\"><rect width=\"600\" height=\"80\"/></svg>\n\
                <svg data-for=\"phone\" viewBox=\"0 0 372 90\"><rect width=\"300\" height=\"80\"/></svg>\n:::\n";
    let body = html(&format!(":::diagram-sequence\n{step}{step}:::\n"));
    assert_eq!(body.matches("fig-tall").count(), 2);
    let opened = Opened::new(&build(&series(vec![chapter("/writing/a", &body)])).expect("a book"));
    assert_eq!(opened.chapter(1).matches("<img").count(), 2);
}
