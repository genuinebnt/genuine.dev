//! A series as one EPUB 3 book ("Take it with you", Extras board): every published part
//! is a chapter, built from the same rendered HTML the page shows.
//!
//! Rendered pages are HTML5; an EPUB's chapters must be well-formed XHTML. `xhtml_body`
//! re-serialises a page through the HTML parser, keeping prose, code and tables and
//! dropping everything that needs a browser (scripts, buttons, diagrams, images).

use std::io::{Cursor, Write};

use scraper::{ElementRef, Html, Node};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::error::AppError;

/// One chapter: a published part.
pub struct Chapter<'a> {
    pub title: &'a str,
    pub body_html: &'a str,
}

/// What the reader's e-book app shows for the book.
pub struct Book<'a> {
    /// Stable across downloads, so a reader's app treats a re-download as the same book.
    pub identifier: &'a str,
    pub title: &'a str,
    pub description: &'a str,
    pub author: &'a str,
    pub chapters: Vec<Chapter<'a>>,
}

const STYLE: &str = "\
body { font-family: serif; line-height: 1.55; }\n\
h1, h2, h3 { font-family: sans-serif; line-height: 1.25; }\n\
pre, code { font-family: monospace; font-size: 0.9em; }\n\
pre { white-space: pre-wrap; overflow-wrap: anywhere; padding: 0.6em; border: 1px solid #8884; }\n\
blockquote { margin-left: 0; padding-left: 1em; border-left: 3px solid #8886; }\n\
table { border-collapse: collapse; }\n\
td, th { border: 1px solid #8886; padding: 0.25em 0.5em; }\n";

const CONTAINER: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
<container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">\
<rootfiles><rootfile full-path=\"OEBPS/content.opf\" media-type=\"application/oebps-package+xml\"/></rootfiles>\
</container>";

/// Elements that only make sense in a browser, dropped along with their contents.
const DROPPED: &[&str] = &[
    "script", "style", "button", "svg", "template", "iframe", "img", "picture", "video", "audio",
    "canvas", "object", "embed", "form", "input", "select", "textarea", "link", "meta", "noscript",
];

const VOID: &[&str] = &["br", "hr", "wbr", "col"];

/// Attributes worth keeping; everything else (`style`, `on*`, `data-*`) is browser business.
const KEPT_ATTRIBUTES: &[&str] = &[
    "id", "class", "href", "title", "lang", "colspan", "rowspan", "start", "type",
];

fn escape(text: &str, into: &mut String, in_attribute: bool) {
    for ch in text.chars() {
        match ch {
            '&' => into.push_str("&amp;"),
            '<' => into.push_str("&lt;"),
            '>' => into.push_str("&gt;"),
            '"' if in_attribute => into.push_str("&quot;"),
            // Control characters other than whitespace are not allowed in XML 1.0.
            c if c.is_control() && !matches!(c, '\n' | '\t' | '\r') => {}
            c => into.push(c),
        }
    }
}

fn write_element(element: ElementRef<'_>, out: &mut String) {
    let name = element.value().name();
    if DROPPED.contains(&name) {
        return;
    }
    out.push('<');
    out.push_str(name);
    for (attribute, value) in element.value().attrs() {
        if KEPT_ATTRIBUTES.contains(&attribute) {
            out.push(' ');
            out.push_str(attribute);
            out.push_str("=\"");
            escape(value, out, true);
            out.push('"');
        }
    }
    if VOID.contains(&name) {
        out.push_str("/>");
        return;
    }
    out.push('>');
    write_children(element, out);
    out.push_str("</");
    out.push_str(name);
    out.push('>');
}

fn write_children(element: ElementRef<'_>, out: &mut String) {
    for child in element.children() {
        match child.value() {
            Node::Text(text) => escape(text, out, false),
            Node::Element(_) => {
                if let Some(child) = ElementRef::wrap(child) {
                    write_element(child, out);
                }
            }
            _ => {}
        }
    }
}

/// A rendered page's body as well-formed XHTML.
pub fn xhtml_body(html: &str) -> String {
    let fragment = Html::parse_fragment(html);
    let mut out = String::new();
    write_children(fragment.root_element(), &mut out);
    out
}

fn xml_text(text: &str) -> String {
    let mut out = String::new();
    escape(text, &mut out, true);
    out
}

fn chapter_file(index: usize) -> String {
    format!("chapter-{:02}.xhtml", index + 1)
}

fn chapter_document(title: &str, body: &str) -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
         <html xmlns=\"http://www.w3.org/1999/xhtml\" xml:lang=\"en\"><head><meta charset=\"utf-8\"/>\
         <title>{title}</title><link rel=\"stylesheet\" href=\"style.css\"/></head>\
         <body><h1>{title}</h1>{body}</body></html>",
        title = xml_text(title),
    )
}

fn navigation_document(book: &Book<'_>) -> String {
    let entries: String = book
        .chapters
        .iter()
        .enumerate()
        .map(|(index, chapter)| {
            format!(
                "<li><a href=\"{}\">{}</a></li>",
                chapter_file(index),
                xml_text(chapter.title)
            )
        })
        .collect();
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
         <html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" xml:lang=\"en\">\
         <head><meta charset=\"utf-8\"/><title>{title}</title></head>\
         <body><nav epub:type=\"toc\"><h1>{title}</h1><ol>{entries}</ol></nav></body></html>",
        title = xml_text(book.title),
    )
}

fn package_document(book: &Book<'_>, modified: &str) -> String {
    let manifest: String = (0..book.chapters.len())
        .map(|index| {
            format!(
                "<item id=\"chapter-{n}\" href=\"{file}\" media-type=\"application/xhtml+xml\"/>",
                n = index + 1,
                file = chapter_file(index)
            )
        })
        .collect();
    let spine: String = (0..book.chapters.len())
        .map(|index| format!("<itemref idref=\"chapter-{}\"/>", index + 1))
        .collect();
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
         <package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"book-id\">\
         <metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">\
         <dc:identifier id=\"book-id\">{identifier}</dc:identifier>\
         <dc:title>{title}</dc:title><dc:creator>{author}</dc:creator>\
         <dc:description>{description}</dc:description><dc:language>en</dc:language>\
         <meta property=\"dcterms:modified\">{modified}</meta></metadata>\
         <manifest><item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/>\
         <item id=\"style\" href=\"style.css\" media-type=\"text/css\"/>{manifest}</manifest>\
         <spine>{spine}</spine></package>",
        identifier = xml_text(book.identifier),
        title = xml_text(book.title),
        author = xml_text(book.author),
        description = xml_text(book.description),
    )
}

/// The book as an `.epub` file's bytes.
pub fn build_epub(book: &Book<'_>, now: OffsetDateTime) -> Result<Vec<u8>, AppError> {
    let modified = now
        .replace_nanosecond(0)
        .unwrap_or(now)
        .format(&Rfc3339)
        .map_err(std::io::Error::other)?;

    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    let deflated = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let mut add = |path: &str, options: SimpleFileOptions, content: &str| -> Result<(), AppError> {
        zip.start_file(path, options)
            .map_err(std::io::Error::from)?;
        zip.write_all(content.as_bytes()).map_err(AppError::from)
    };

    // Readers sniff the first stored entry to recognise an EPUB, so this one is first and uncompressed.
    add("mimetype", stored, "application/epub+zip")?;
    add("META-INF/container.xml", deflated, CONTAINER)?;
    add(
        "OEBPS/content.opf",
        deflated,
        &package_document(book, &modified),
    )?;
    add("OEBPS/nav.xhtml", deflated, &navigation_document(book))?;
    add("OEBPS/style.css", deflated, STYLE)?;
    for (index, chapter) in book.chapters.iter().enumerate() {
        let document = chapter_document(chapter.title, &xhtml_body(chapter.body_html));
        add(
            &format!("OEBPS/{}", chapter_file(index)),
            deflated,
            &document,
        )?;
    }
    let bytes = zip.finish().map_err(std::io::Error::from)?;
    Ok(bytes.into_inner())
}

#[cfg(test)]
mod tests {
    use std::io::Read;

    use zip::ZipArchive;

    use super::*;

    #[test]
    fn xhtml_closes_void_tags_and_drops_what_needs_a_browser() {
        let html = "<p>a<br>b &amp; c</p><img src=\"/x.png\" alt=\"x\"><button>Copy</button>\
                    <script>alert(1)</script><pre class=\"code\" onclick=\"x()\">1 &lt; 2</pre>";
        assert_eq!(
            xhtml_body(html),
            "<p>a<br/>b &amp; c</p><pre class=\"code\">1 &lt; 2</pre>"
        );
    }

    #[test]
    fn xhtml_keeps_links_and_table_spans_but_not_inline_styles() {
        let html = "<table><tr><td colspan=\"2\" style=\"color:red\"><a href=\"/writing/x?a=1&b=2\">x</a></td></tr></table>";
        let out = xhtml_body(html);
        assert!(out.contains("colspan=\"2\""));
        assert!(!out.contains("style"));
        assert!(out.contains("href=\"/writing/x?a=1&amp;b=2\""));
    }

    #[test]
    fn the_book_starts_with_a_stored_mimetype_and_holds_every_chapter() {
        let book = Book {
            identifier: "urn:uuid:11111111-1111-1111-1111-111111111111",
            title: "Lock-free & friends",
            description: "From a queue to hazard pointers.",
            author: "genuine",
            chapters: vec![
                Chapter {
                    title: "Part 1",
                    body_html: "<p>one</p>",
                },
                Chapter {
                    title: "Part 2",
                    body_html: "<p>two<br></p>",
                },
            ],
        };
        let bytes = build_epub(&book, OffsetDateTime::UNIX_EPOCH).unwrap();
        let mut archive = ZipArchive::new(Cursor::new(bytes)).unwrap();

        let first = archive.by_index(0).unwrap();
        assert_eq!(first.name().unwrap(), "mimetype");
        assert_eq!(first.compression(), CompressionMethod::Stored);
        drop(first);

        let mut package = String::new();
        archive
            .by_name("OEBPS/content.opf")
            .unwrap()
            .read_to_string(&mut package)
            .unwrap();
        assert!(package.contains("<dc:title>Lock-free &amp; friends</dc:title>"));
        assert!(package.contains("<itemref idref=\"chapter-2\"/>"));
        assert!(package.contains("1970-01-01T00:00:00Z"));

        let mut chapter = String::new();
        archive
            .by_name("OEBPS/chapter-02.xhtml")
            .unwrap()
            .read_to_string(&mut chapter)
            .unwrap();
        assert!(chapter.contains("<h1>Part 2</h1><p>two<br/></p>"));
    }
}
