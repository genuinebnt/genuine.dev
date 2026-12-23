//! Published posts as an EPUB 3 book.
//!
//! No IO and no database: the caller hands over rendered pages and the bytes of their uploaded images, and gets the file
//! back. The same input always gives the same bytes.

mod cover;
mod drawing;
mod figures;
mod look;
mod notation;
mod page;
mod photo;
mod xml;

use std::collections::HashMap;
use std::fmt::Write as _;
use std::io::{Cursor, Write as _};

use time::OffsetDateTime;
use time::macros::format_description;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

pub use look::picture_of;
pub use page::upload_names;
use page::{Asset, ChapterPlace, Page, Surroundings};
use xml::{escape_attribute, escape_text};

#[derive(Debug, thiserror::Error)]
pub enum BookError {
    #[error("the book's file could not be written: {0}")]
    Archive(#[from] zip::result::ZipError),
    #[error("the book's file could not be written: {0}")]
    Io(#[from] std::io::Error),
}

pub enum Kind {
    /// Several posts, each a chapter behind a title page and a list of contents.
    Series,
    /// One post, which opens on its own title.
    Article,
}

pub struct Book {
    pub kind: Kind,
    /// Stable across downloads, so a reader's app treats a re-download as the same book.
    pub identifier: String,
    pub title: String,
    pub description: String,
    pub author: String,
    /// The site's address without a slash at the end, for links back to it.
    pub site_url: String,
    /// Where the series or the article itself is on the site.
    pub path: String,
    pub published: Option<OffsetDateTime>,
    /// When its text last changed.
    pub modified: OffsetDateTime,
    pub subjects: Vec<String>,
    /// The series an article belongs to, and its place in it.
    pub collection: Option<(String, usize)>,
    /// The cover's one colour: a hex colour that reads on a near-black ground.
    pub accent: String,
    pub chapters: Vec<Chapter>,
    /// The bytes of the uploaded images the chapters show ([`upload_names`]), by name.
    pub uploads: HashMap<String, Vec<u8>>,
}

/// One post.
pub struct Chapter {
    pub title: String,
    pub summary: String,
    pub path: String,
    pub body_html: String,
    pub reading_minutes: u32,
    pub sources: Vec<Source>,
}

/// One of a post's "Sources and further reading".
pub struct Source {
    pub title: String,
    pub url: String,
    pub author: Option<String>,
    pub note: Option<String>,
}

const STYLE: &str = include_str!("book.css");

const CONTAINER: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
<container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">\
<rootfiles><rootfile full-path=\"OEBPS/content.opf\" media-type=\"application/oebps-package+xml\"/></rootfiles>\
</container>";

/// A chapter as it stands in the book.
struct Bound<'a> {
    chapter: &'a Chapter,
    file: String,
    page: Page,
}

/// Builds the book as the bytes of an `.epub` file.
pub fn build(book: &Book) -> Result<Vec<u8>, BookError> {
    let chapters = bind(book);
    let entries: Vec<String> = match book.kind {
        Kind::Series => book
            .chapters
            .iter()
            .map(|chapter| chapter.title.clone())
            .collect(),
        Kind::Article => sections(&chapters)
            .map(|heading| heading.text.clone())
            .collect(),
    };
    let cover = cover::draw(&cover::Cover {
        eyebrow: &eyebrow(book),
        title: &book.title,
        description: &book.description,
        entries: &entries,
        author: &book.author,
        site: site_name(book),
        accent: &book.accent,
    });

    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    // The format asks for this entry first and uncompressed, so a reader can recognise the file from its first bytes.
    zip.start_file(
        "mimetype",
        SimpleFileOptions::default().compression_method(CompressionMethod::Stored),
    )?;
    zip.write_all(b"application/epub+zip")?;
    let mut add = |path: &str, bytes: &[u8]| -> Result<(), BookError> {
        zip.start_file(
            path,
            SimpleFileOptions::default().compression_method(CompressionMethod::Deflated),
        )?;
        Ok(zip.write_all(bytes)?)
    };
    add("META-INF/container.xml", CONTAINER.as_bytes())?;
    add(
        "OEBPS/content.opf",
        package_document(book, &chapters, cover.is_some()).as_bytes(),
    )?;
    add(
        "OEBPS/nav.xhtml",
        contents_page(book, &chapters, cover.is_some()).as_bytes(),
    )?;
    add("OEBPS/toc.ncx", older_contents(book, &chapters).as_bytes())?;
    add("OEBPS/style.css", STYLE.as_bytes())?;
    if let Some(cover) = &cover {
        add("OEBPS/images/cover.png", cover)?;
        add("OEBPS/cover.xhtml", cover_page(book).as_bytes())?;
    }
    if let Kind::Series = book.kind {
        add("OEBPS/title.xhtml", title_page(book, &chapters).as_bytes())?;
    }
    for (index, bound) in chapters.iter().enumerate() {
        add(
            &format!("OEBPS/{}", bound.file),
            chapter_page(book, &chapters, index).as_bytes(),
        )?;
        for Asset { path, bytes, .. } in &bound.page.assets {
            add(&format!("OEBPS/{path}"), bytes)?;
        }
    }
    Ok(zip.finish()?.into_inner())
}

fn bind<'a>(book: &'a Book) -> Vec<Bound<'a>> {
    let file = |index: usize| format!("chapter-{:02}.xhtml", index + 1);
    let places: HashMap<String, ChapterPlace> = book
        .chapters
        .iter()
        .enumerate()
        .map(|(index, chapter)| {
            (
                chapter.path.clone(),
                ChapterPlace {
                    file: file(index),
                    ids: page::ids_of(&chapter.body_html),
                },
            )
        })
        .collect();
    book.chapters
        .iter()
        .enumerate()
        .map(|(index, chapter)| Bound {
            chapter,
            file: file(index),
            page: page::convert(
                &chapter.body_html,
                &Surroundings {
                    site_url: &book.site_url,
                    path: &chapter.path,
                    chapters: &places,
                    uploads: &book.uploads,
                    asset_prefix: format!("c{:02}", index + 1),
                },
            ),
        })
        .collect()
}

fn sections<'a>(chapters: &'a [Bound<'a>]) -> impl Iterator<Item = &'a page::Heading> {
    chapters.iter().flat_map(|bound| &bound.page.headings)
}

fn eyebrow(book: &Book) -> String {
    match (&book.kind, book.subjects.first()) {
        (Kind::Series, _) if book.chapters.len() == 1 => "Series · 1 part".to_owned(),
        (Kind::Series, _) => format!("Series · {} parts", book.chapters.len()),
        (Kind::Article, Some(subject)) => format!("Article · {subject}"),
        (Kind::Article, None) => "Article".to_owned(),
    }
}

fn site_name(book: &Book) -> &str {
    book.site_url
        .split_once("://")
        .map_or(&book.site_url, |(_, host)| host)
}

fn day(at: OffsetDateTime) -> String {
    at.format(format_description!(
        "[day padding:none] [month repr:long] [year]"
    ))
    .unwrap_or_default()
}

/// One XHTML file of the book.
fn xhtml(title: &str, body: &str) -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE html>\n\
         <html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" lang=\"en\" xml:lang=\"en\">\
         <head><meta charset=\"utf-8\"/><title>{}</title><link rel=\"stylesheet\" type=\"text/css\" href=\"style.css\"/></head>\
         {body}</html>",
        escape_text(title)
    )
}

fn cover_page(book: &Book) -> String {
    let body = format!(
        "<body class=\"cover\" epub:type=\"cover\"><div><img src=\"images/cover.png\" alt=\"Cover: {}\" role=\"doc-cover\"/></div></body>",
        escape_attribute(&book.title)
    );
    xhtml(&book.title, &body)
}

fn title_page(book: &Book, chapters: &[Bound<'_>]) -> String {
    let mut body = format!(
        "<body epub:type=\"frontmatter\"><section class=\"title-page\" epub:type=\"titlepage\"><p class=\"eyebrow\">{}</p><h1>{}</h1>",
        escape_text(&eyebrow(book)),
        escape_text(&book.title)
    );
    if !book.description.is_empty() {
        let _ = write!(body, "<p>{}</p>", escape_text(&book.description));
    }
    let _ = write!(
        body,
        "<p class=\"by\"><b>{}</b></p>{}</section></body>",
        escape_text(&book.author),
        about(book, chapters)
    );
    xhtml(&book.title, &body)
}

/// What a reader should know about this copy: how old it is, and what became of the parts that move.
fn about(book: &Book, chapters: &[Bound<'_>]) -> String {
    let address = format!("{}{}", book.site_url, book.path);
    let shown = address
        .split_once("://")
        .map_or(address.as_str(), |(_, rest)| rest);
    let mut out = format!(
        "<p class=\"about\">Text as of {}. The newest version is at <a href=\"{}\">{}</a>.",
        day(book.modified),
        escape_attribute(&address),
        escape_text(shown)
    );
    if chapters
        .iter()
        .any(|bound| bound.page.body.contains("class=\"live\""))
    {
        out.push_str(
            " What moves or answers there is laid out step by step here, and the link under it opens the live one.",
        );
    }
    if chapters.iter().any(|bound| !bound.page.assets.is_empty()) {
        out.push_str(" Double-tap a drawing to open it larger.");
    }
    out.push_str("</p>");
    out
}

fn chapter_page(book: &Book, chapters: &[Bound<'_>], index: usize) -> String {
    let Bound { chapter, page, .. } = &chapters[index];
    let place = match book.kind {
        Kind::Series => format!("Part {} of {}", index + 1, chapters.len()),
        Kind::Article => eyebrow(book),
    };
    let mut body = format!(
        "<body epub:type=\"bodymatter\"><section epub:type=\"chapter\" role=\"doc-chapter\">\
         <header><p class=\"ch-n\">{}</p><h1>{}</h1>",
        escape_text(&place),
        escape_text(&chapter.title)
    );
    if !chapter.summary.is_empty() {
        let _ = write!(
            body,
            "<p class=\"ch-sum\">{}</p>",
            escape_text(&chapter.summary)
        );
    }
    let by = if let Kind::Article = book.kind {
        format!("{} · ", book.author)
    } else {
        String::new()
    };
    let _ = write!(
        body,
        "<p class=\"ch-meta\">{}{} min read · <a href=\"{}\">Read it on the site</a></p></header>{}",
        escape_text(&by),
        chapter.reading_minutes.max(1),
        escape_attribute(&format!("{}{}", book.site_url, chapter.path)),
        page.body
    );
    body.push_str(&sources(&chapter.sources));
    if let Kind::Article = book.kind {
        body.push_str("<hr/>");
        body.push_str(&about(book, chapters));
    }
    body.push_str("</section></body>");
    xhtml(&chapter.title, &body)
}

fn sources(sources: &[Source]) -> String {
    if sources.is_empty() {
        return String::new();
    }
    let mut out =
        String::from("<section class=\"sources\"><h2>Sources and further reading</h2><ol>");
    for source in sources {
        let _ = write!(
            out,
            "<li><a href=\"{}\">{}</a>",
            escape_attribute(&source.url),
            escape_text(&source.title)
        );
        let host = source
            .url
            .split_once("://")
            .and_then(|(_, rest)| rest.split('/').next());
        let host = host.map(|host| host.trim_start_matches("www."));
        let credit: Vec<&str> = [source.author.as_deref(), host]
            .into_iter()
            .flatten()
            .collect();
        let _ = write!(out, "<small>{}</small>", escape_text(&credit.join(" · ")));
        if let Some(note) = &source.note {
            let _ = write!(out, "<small>{}</small>", escape_text(note));
        }
        out.push_str("</li>");
    }
    out.push_str("</ol></section>");
    out
}

/// The contents: shown as a page in a series, and behind the reader's own contents button in both.
fn contents_page(book: &Book, chapters: &[Bound<'_>], has_cover: bool) -> String {
    let mut body = String::from(
        "<body epub:type=\"frontmatter\"><nav class=\"contents\" epub:type=\"toc\" role=\"doc-toc\" id=\"toc\"><h1>Contents</h1><ol>",
    );
    for Bound {
        chapter,
        file,
        page,
    } in chapters
    {
        let _ = write!(
            body,
            "<li><a href=\"{file}\">{}</a>",
            escape_text(&chapter.title)
        );
        if !page.headings.is_empty() {
            body.push_str("<ol>");
            for heading in &page.headings {
                let _ = write!(
                    body,
                    "<li><a href=\"{file}#{}\">{}</a></li>",
                    escape_attribute(&heading.id),
                    escape_text(&heading.text)
                );
            }
            body.push_str("</ol>");
        }
        body.push_str("</li>");
    }
    body.push_str("</ol></nav><nav epub:type=\"landmarks\" hidden=\"hidden\"><h2>Guide</h2><ol>");
    if has_cover {
        body.push_str("<li><a epub:type=\"cover\" href=\"cover.xhtml\">Cover</a></li>");
    }
    if let Kind::Series = book.kind {
        body.push_str("<li><a epub:type=\"toc\" href=\"nav.xhtml#toc\">Contents</a></li>");
    }
    body.push_str(
        "<li><a epub:type=\"bodymatter\" href=\"chapter-01.xhtml\">Start of the text</a></li></ol></nav></body>",
    );
    xhtml(&format!("Contents · {}", book.title), &body)
}

/// The contents in the EPUB 2 form that Kindle's converter and older readers look for.
fn older_contents(book: &Book, chapters: &[Bound<'_>]) -> String {
    let mut points = String::new();
    let mut count = 0;
    let mut open = |points: &mut String, text: &str, target: &str| {
        count += 1;
        let _ = write!(
            points,
            "<navPoint id=\"n{count}\"><navLabel><text>{}</text></navLabel><content src=\"{}\"/>",
            escape_text(text),
            escape_attribute(target)
        );
    };
    for Bound {
        chapter,
        file,
        page,
    } in chapters
    {
        open(&mut points, &chapter.title, file);
        for heading in &page.headings {
            open(
                &mut points,
                &heading.text,
                &format!("{file}#{}", heading.id),
            );
            points.push_str("</navPoint>");
        }
        points.push_str("</navPoint>");
    }
    let depth = if sections(chapters).next().is_some() {
        2
    } else {
        1
    };
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
         <ncx xmlns=\"http://www.daisy.org/z3986/2005/ncx/\" version=\"2005-1\"><head>\
         <meta name=\"dtb:uid\" content=\"{}\"/><meta name=\"dtb:depth\" content=\"{depth}\"/>\
         <meta name=\"dtb:totalPageCount\" content=\"0\"/><meta name=\"dtb:maxPageNumber\" content=\"0\"/></head>\
         <docTitle><text>{}</text></docTitle><navMap>{points}</navMap></ncx>",
        escape_attribute(&book.identifier),
        escape_text(&book.title)
    )
}

fn package_document(book: &Book, chapters: &[Bound<'_>], has_cover: bool) -> String {
    let timestamp = format_description!("[year]-[month]-[day]T[hour]:[minute]:[second]Z");
    let modified = book
        .modified
        .to_offset(time::UtcOffset::UTC)
        .format(timestamp)
        .unwrap_or_default();
    let mut metadata = format!(
        "<dc:identifier id=\"id\">{}</dc:identifier><dc:title>{}</dc:title><dc:language>en</dc:language>\
         <dc:creator>{}</dc:creator><dc:publisher>{}</dc:publisher><dc:source>{}</dc:source>\
         <meta property=\"dcterms:modified\">{modified}</meta>",
        escape_text(&book.identifier),
        escape_text(&book.title),
        escape_text(&book.author),
        escape_text(site_name(book)),
        escape_text(&format!("{}{}", book.site_url, book.path)),
    );
    if !book.description.is_empty() {
        let _ = write!(
            metadata,
            "<dc:description>{}</dc:description>",
            escape_text(&book.description)
        );
    }
    if let Some(day) = book
        .published
        .and_then(|at| at.format(format_description!("[year]-[month]-[day]")).ok())
    {
        let _ = write!(metadata, "<dc:date>{day}</dc:date>");
    }
    for subject in &book.subjects {
        let _ = write!(
            metadata,
            "<dc:subject>{}</dc:subject>",
            escape_text(subject)
        );
    }
    if let Some((series, place)) = &book.collection {
        let _ = write!(
            metadata,
            "<meta property=\"belongs-to-collection\" id=\"series\">{}</meta>\
             <meta refines=\"#series\" property=\"collection-type\">series</meta>\
             <meta refines=\"#series\" property=\"group-position\">{place}</meta>",
            escape_text(series)
        );
    }
    // Every drawing carries words and every formula its source, so the whole book can be read aloud.
    metadata.push_str(
        "<meta property=\"schema:accessMode\">textual</meta><meta property=\"schema:accessMode\">visual</meta>\
         <meta property=\"schema:accessModeSufficient\">textual</meta>\
         <meta property=\"schema:accessibilityFeature\">alternativeText</meta>\
         <meta property=\"schema:accessibilityFeature\">tableOfContents</meta>\
         <meta property=\"schema:accessibilityFeature\">readingOrder</meta>\
         <meta property=\"schema:accessibilityHazard\">none</meta>\
         <meta property=\"ibooks:specified-fonts\">true</meta>",
    );

    let mut manifest = String::from(
        "<item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/>\
         <item id=\"ncx\" href=\"toc.ncx\" media-type=\"application/x-dtbncx+xml\"/>\
         <item id=\"style\" href=\"style.css\" media-type=\"text/css\"/>",
    );
    let mut spine = String::new();
    if has_cover {
        metadata.push_str("<meta name=\"cover\" content=\"cover-image\"/>");
        manifest.push_str(
            "<item id=\"cover-image\" href=\"images/cover.png\" media-type=\"image/png\" properties=\"cover-image\"/>\
             <item id=\"cover\" href=\"cover.xhtml\" media-type=\"application/xhtml+xml\"/>",
        );
        spine.push_str("<itemref idref=\"cover\"/>");
    }
    if let Kind::Series = book.kind {
        manifest.push_str(
            "<item id=\"title\" href=\"title.xhtml\" media-type=\"application/xhtml+xml\"/>",
        );
        spine.push_str("<itemref idref=\"title\"/><itemref idref=\"nav\"/>");
    }
    for (index, Bound { file, page, .. }) in chapters.iter().enumerate() {
        let properties = if page.has_math {
            " properties=\"mathml\""
        } else {
            ""
        };
        let _ = write!(
            manifest,
            "<item id=\"c{index}\" href=\"{file}\" media-type=\"application/xhtml+xml\"{properties}/>"
        );
        let _ = write!(spine, "<itemref idref=\"c{index}\"/>");
        for (number, asset) in page.assets.iter().enumerate() {
            let _ = write!(
                manifest,
                "<item id=\"c{index}-{number}\" href=\"{}\" media-type=\"{}\"/>",
                asset.path, asset.media_type
            );
        }
    }
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
         <package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"id\" xml:lang=\"en\" \
         prefix=\"ibooks: http://vocabulary.itunes.apple.com/rdf/ibooks/vocabulary-extensions-1.0/\">\
         <metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">{metadata}</metadata>\
         <manifest>{manifest}</manifest><spine toc=\"ncx\">{spine}</spine></package>"
    )
}
