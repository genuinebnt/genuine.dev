//! A document's external references: the papers, blog posts, articles and videos it draws on,
//! shown after the body and kept in the document's `metadata.references`, in reading order.

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use url::{Host, Url};

use super::DomainError;

pub const MAX_REFERENCES: usize = 50;
const TITLE_MAX: usize = 200;
const AUTHOR_MAX: usize = 120;
const NOTE_MAX: usize = 400;
const URL_MAX: usize = 2000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReferenceKind {
    Paper,
    Blog,
    Article,
    Video,
}

/// A reference's `cite` is a text-quote anchor (AGENT-PLAN §39), found again by its words rather than its position;
/// the type and the search live in `agent-core` so the editor, the reader and this backend agree on both. If the
/// words are rewritten the anchor stops matching and the reader shows no mark.
pub use agent_core::anchor::TextQuote;
use agent_core::anchor::{CONTEXT_MAX as QUOTE_CONTEXT_MAX, QUOTE_MAX};

fn parse_quote(raw: TextQuote) -> Result<TextQuote, DomainError> {
    Ok(TextQuote {
        quote: bounded(&raw.quote, "a cited passage", QUOTE_MAX, true)?,
        prefix: optional(
            raw.prefix,
            "the text before a cited passage",
            QUOTE_CONTEXT_MAX,
        )?,
        suffix: optional(
            raw.suffix,
            "the text after a cited passage",
            QUOTE_CONTEXT_MAX,
        )?,
    })
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Reference {
    pub kind: ReferenceKind,
    pub title: String,
    pub url: String,
    /// The paper's authors, the blog or the channel: whoever a reader would credit.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author: Option<String>,
    /// Why it is listed: what the reader will find there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    /// The sentence this reference supports; the reader marks it with the reference's number.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cite: Option<TextQuote>,
}

impl Reference {
    /// Trims and checks a reference as the editor sent it. A YouTube video link is always a
    /// [`ReferenceKind::Video`] and is stored in its canonical watch form, so the same video
    /// pasted as `youtu.be/…`, `/shorts/…` or with tracking parameters is one address.
    pub fn parse(raw: Reference) -> Result<Self, DomainError> {
        let title = bounded(&raw.title, "a title", TITLE_MAX, true)?;
        let url = parse_url(&raw.url)?;
        let youtube_video = youtube_video_id(&url);
        Ok(Self {
            kind: if youtube_video.is_some() {
                ReferenceKind::Video
            } else {
                raw.kind
            },
            title,
            url: youtube_video.map_or_else(
                || url.to_string(),
                |id| format!("https://www.youtube.com/watch?v={id}"),
            ),
            author: optional(raw.author, "an author", AUTHOR_MAX)?,
            note: optional(raw.note, "a note", NOTE_MAX)?,
            cite: raw.cite.map(parse_quote).transpose()?,
        })
    }
}

/// Where a reference's cited sentence is in the body now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CiteState {
    /// The reference is not tied to a sentence.
    Untied,
    /// The sentence is in the body, in the `block`-th top-level block (from 0); `exact` is false when its words were
    /// lightly edited since the anchor was made.
    Found { block: usize, exact: bool },
    /// The words are gone: the reader shows no mark and the editor says "no longer in text".
    Gone,
}

impl Reference {
    /// Whether the sentence this reference supports can still be found in the body's blocks (each block's text, as the
    /// editor reads it).
    pub fn cite_state<B: AsRef<str>>(&self, blocks: &[B]) -> CiteState {
        let Some(cite) = &self.cite else {
            return CiteState::Untied;
        };
        match agent_core::anchor::locate_quote(blocks, cite) {
            Some(found) => CiteState::Found {
                block: found.block,
                exact: found.exact,
            },
            None => CiteState::Gone,
        }
    }
}

/// Where the list lives in a document's metadata.
pub const METADATA_KEY: &str = "references";

/// Validates `metadata.references` and rewrites it in canonical form; an empty list removes the
/// key. A row with neither title nor address is an unfilled editor row and is dropped, so a half
/// -typed row is the only thing that fails the save.
pub fn normalize_metadata(metadata: &mut JsonValue) -> Result<(), DomainError> {
    let Some(map) = metadata.as_object_mut() else {
        return Ok(());
    };
    let Some(raw_list) = map.remove(METADATA_KEY) else {
        return Ok(());
    };
    let rows: Vec<Reference> = serde_json::from_value(raw_list).map_err(|_| {
        DomainError::Validation(
            "references are a list of { kind, title, url, author?, note? }".to_owned(),
        )
    })?;
    let mut references = Vec::with_capacity(rows.len());
    for row in rows {
        if row.title.trim().is_empty() && row.url.trim().is_empty() {
            continue;
        }
        references.push(Reference::parse(row)?);
    }
    if references.len() > MAX_REFERENCES {
        return Err(DomainError::Validation(format!(
            "at most {MAX_REFERENCES} references"
        )));
    }
    if !references.is_empty() {
        map.insert(
            METADATA_KEY.to_owned(),
            serde_json::to_value(references).map_err(|_| {
                DomainError::Validation("references could not be stored".to_owned())
            })?,
        );
    }
    Ok(())
}

/// The references stored on a document. Whatever no longer parses is left out: a page must
/// still render when an old or hand-edited row is wrong.
pub fn references_from_metadata(metadata: &JsonValue) -> Vec<Reference> {
    metadata
        .get(METADATA_KEY)
        .and_then(JsonValue::as_array)
        .into_iter()
        .flatten()
        .filter_map(|row| serde_json::from_value::<Reference>(row.clone()).ok())
        .collect()
}

/// The address with what does not change the page it points at removed, so two spellings compare equal:
/// `www.`, a trailing slash, tracking parameters, a fragment, an arXiv version or PDF address, a YouTube
/// share link, an arXiv paper's own DOI. Mirrors `canonicalAddress` in `frontend/lib/referenceDetect.ts`,
/// and both are tested against the same cases.
pub fn canonical_address(value: &str) -> String {
    let value = value.trim();
    let Ok(url) = Url::parse(value) else {
        return value.to_lowercase();
    };
    if let Some(video) = youtube_video_id(&url) {
        return format!("youtube.com/watch?v={video}");
    }
    let host = url
        .host_str()
        .unwrap_or_default()
        .trim_start_matches("www.")
        .to_lowercase();
    let mut path = url.path().trim_end_matches('/').to_owned();
    if host == "arxiv.org" {
        path = path.replacen("/pdf/", "/abs/", 1);
        path = path.strip_suffix(".pdf").unwrap_or(&path).to_owned();
        path = strip_version(&path);
    }
    if host == "doi.org" || host == "dx.doi.org" {
        let lower = path.to_lowercase();
        if let Some(id) = lower.strip_prefix("/10.48550/arxiv.") {
            return format!("arxiv.org/abs/{}", strip_version(id));
        }
        return format!("doi.org{lower}");
    }
    let kept: Vec<(String, String)> = url
        .query_pairs()
        .filter(|(name, _)| {
            !(name.starts_with("utm_")
                || name.starts_with("fbclid")
                || name.starts_with("gclid")
                || name == "ref")
        })
        .map(|(name, value)| (name.into_owned(), value.into_owned()))
        .collect();
    let search = if kept.is_empty() {
        String::new()
    } else {
        format!(
            "?{}",
            url::form_urlencoded::Serializer::new(String::new())
                .extend_pairs(kept)
                .finish()
        )
    };
    format!("{host}{path}{search}")
}

/// `…/1706.03762v7` without its `v7`.
fn strip_version(text: &str) -> String {
    match text.rsplit_once('v') {
        Some((base, version))
            if !version.is_empty() && version.chars().all(|c| c.is_ascii_digit()) =>
        {
            base.to_owned()
        }
        _ => text.to_owned(),
    }
}

/// A reference as a Markdown list item, for places that carry the body as plain Markdown (the
/// GitHub mirror).
pub fn markdown_item(reference: &Reference) -> String {
    let title = reference.title.replace('[', "\\[").replace(']', "\\]");
    let mut line = format!("- [{title}]({})", reference.url.replace(')', "%29"));
    if let Some(author) = &reference.author {
        line.push_str(&format!(" — {author}"));
    }
    if let Some(note) = &reference.note {
        line.push_str(&format!(". {note}"));
    }
    line
}

fn parse_url(text: &str) -> Result<Url, DomainError> {
    let text = text.trim();
    let invalid = || DomainError::Validation("a reference needs an http(s) address".to_owned());
    if text.is_empty() || text.chars().count() > URL_MAX {
        return Err(invalid());
    }
    let url = Url::parse(text).map_err(|_| invalid())?;
    if !matches!(url.scheme(), "http" | "https") || url.host().is_none() {
        return Err(invalid());
    }
    Ok(url)
}

const YOUTUBE_HOSTS: [&str; 5] = [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "www.youtube-nocookie.com",
];

/// The video a YouTube link points at. Channels, playlists and the home page have none.
pub(crate) fn youtube_video_id(url: &Url) -> Option<String> {
    let Some(Host::Domain(host)) = url.host() else {
        return None;
    };
    let host = host.to_ascii_lowercase();
    let mut segments = url.path_segments()?.filter(|segment| !segment.is_empty());
    let candidate = if host == "youtu.be" {
        segments.next().map(str::to_owned)
    } else if YOUTUBE_HOSTS.contains(&host.as_str()) {
        match segments.next()? {
            "watch" => url
                .query_pairs()
                .find(|(key, _)| key == "v")
                .map(|(_, value)| value.into_owned()),
            "shorts" | "embed" | "live" | "v" => segments.next().map(str::to_owned),
            _ => None,
        }
    } else {
        None
    }?;
    let is_video_id = candidate.len() == 11
        && candidate
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'));
    is_video_id.then_some(candidate)
}

fn folded(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn bounded(text: &str, what: &str, max: usize, required: bool) -> Result<String, DomainError> {
    let text = folded(text);
    if (required && text.is_empty()) || text.chars().count() > max {
        let low = if required { 1 } else { 0 };
        return Err(DomainError::Validation(format!(
            "{what} of {low}-{max} characters"
        )));
    }
    Ok(text)
}

fn optional(text: Option<String>, what: &str, max: usize) -> Result<Option<String>, DomainError> {
    text.map(|text| bounded(&text, what, max, false))
        .transpose()
        .map(|text| text.filter(|text| !text.is_empty()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn reference(url: &str) -> Reference {
        Reference {
            kind: ReferenceKind::Article,
            title: "  The  ABA problem ".to_owned(),
            url: url.to_owned(),
            author: Some("  ".to_owned()),
            note: None,
            cite: None,
        }
    }

    #[test]
    fn trims_text_and_drops_a_blank_author() {
        let parsed = Reference::parse(reference("https://example.com/aba")).unwrap();
        assert_eq!(parsed.title, "The ABA problem");
        assert_eq!(parsed.author, None);
    }

    #[test]
    fn rejects_an_address_that_is_not_http() {
        for url in [
            "javascript:alert(1)",
            "ftp://example.com/x",
            "example.com",
            "",
        ] {
            assert!(Reference::parse(reference(url)).is_err(), "{url}");
        }
    }

    #[test]
    fn every_youtube_form_of_a_video_is_one_watch_address() {
        let forms = [
            "https://youtu.be/dQw4w9WgXcQ?t=42",
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLx&utm_source=x",
            "https://m.youtube.com/shorts/dQw4w9WgXcQ",
            "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
        ];
        for form in forms {
            let parsed = Reference::parse(reference(form)).unwrap();
            assert_eq!(parsed.url, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
            assert_eq!(parsed.kind, ReferenceKind::Video, "{form}");
        }
    }

    #[test]
    fn a_youtube_channel_is_kept_as_written() {
        let parsed = Reference::parse(reference("https://www.youtube.com/@jonhoo")).unwrap();
        assert_eq!(parsed.url, "https://www.youtube.com/@jonhoo");
        assert_eq!(parsed.kind, ReferenceKind::Article);
    }

    #[test]
    fn a_lookalike_host_is_not_youtube() {
        let parsed =
            Reference::parse(reference("https://notyoutube.com/watch?v=dQw4w9WgXcQ")).unwrap();
        assert_eq!(parsed.kind, ReferenceKind::Article);
    }

    #[test]
    fn normalizing_drops_unfilled_rows_and_removes_an_empty_list() {
        let mut metadata = json!({ "references": [
            { "kind": "paper", "title": "", "url": "" },
            { "kind": "paper", "title": "Hazard Pointers", "url": "https://example.com/hp" },
        ]});
        normalize_metadata(&mut metadata).unwrap();
        assert_eq!(metadata["references"].as_array().unwrap().len(), 1);

        let mut empty =
            json!({ "topic": "rust", "references": [{ "kind": "blog", "title": "", "url": "" }] });
        normalize_metadata(&mut empty).unwrap();
        assert_eq!(empty, json!({ "topic": "rust" }));
    }

    #[test]
    fn normalizing_rejects_a_half_filled_row() {
        let mut metadata =
            json!({ "references": [{ "kind": "blog", "title": "A post", "url": "" }] });
        assert!(normalize_metadata(&mut metadata).is_err());
    }

    #[test]
    fn normalizing_rejects_an_unknown_kind_and_too_many_rows() {
        let mut unknown =
            json!({ "references": [{ "kind": "podcast", "title": "T", "url": "https://e.com" }] });
        assert!(normalize_metadata(&mut unknown).is_err());

        let rows: Vec<_> = (0..=MAX_REFERENCES)
            .map(|n| json!({ "kind": "blog", "title": "T", "url": format!("https://e.com/{n}") }))
            .collect();
        let mut many = json!({ "references": rows });
        assert!(normalize_metadata(&mut many).is_err());
    }

    #[test]
    fn reading_skips_a_row_that_no_longer_parses() {
        let metadata = json!({ "references": [
            { "kind": "paper", "title": "Kept", "url": "https://e.com/a" },
            { "kind": "podcast", "title": "Skipped", "url": "https://e.com/b" },
        ]});
        let read = references_from_metadata(&metadata);
        assert_eq!(read.len(), 1);
        assert_eq!(read[0].title, "Kept");
    }

    #[test]
    fn a_cited_passage_is_folded_bounded_and_kept_through_normalizing() {
        let mut metadata = json!({ "references": [{
            "kind": "paper", "title": "Hazard Pointers", "url": "https://e.com/hp",
            "cite": { "quote": "a recycled  address\nlooks identical", "prefix": " so ", "suffix": "" }
        }]});
        normalize_metadata(&mut metadata).unwrap();
        let cite = &metadata["references"][0]["cite"];
        assert_eq!(cite["quote"], "a recycled address looks identical");
        assert_eq!(cite["prefix"], "so");
        assert!(cite.get("suffix").is_none());
    }

    #[test]
    fn a_cited_passage_must_have_words_and_a_sane_length() {
        for quote in ["   ".to_owned(), "x".repeat(QUOTE_MAX + 1)] {
            let mut metadata = json!({ "references": [{
                "kind": "paper", "title": "T", "url": "https://e.com/a", "cite": { "quote": quote }
            }]});
            assert!(normalize_metadata(&mut metadata).is_err());
        }
    }

    #[test]
    fn spellings_of_one_address_compare_equal() {
        let same = [
            (
                "https://www.Example.com/a/?utm_source=x#top",
                "https://example.com/a",
            ),
            (
                "https://arxiv.org/pdf/1706.03762v7",
                "https://arxiv.org/abs/1706.03762",
            ),
            (
                "https://arxiv.org/abs/1706.03762v2.pdf",
                "https://arxiv.org/abs/1706.03762",
            ),
            (
                "https://doi.org/10.48550/arxiv.2511.09410",
                "https://arxiv.org/abs/2511.09410v2",
            ),
            (
                "https://youtu.be/dQw4w9WgXcQ",
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3",
            ),
            (
                "https://doi.org/10.1109/TPDS.2004.8",
                "https://dx.doi.org/10.1109/tpds.2004.8/",
            ),
        ];
        for (a, b) in same {
            assert_eq!(canonical_address(a), canonical_address(b), "{a} / {b}");
        }
    }

    #[test]
    fn a_parameter_that_changes_the_page_makes_a_different_address() {
        assert_ne!(
            canonical_address("https://example.com/a?id=1"),
            canonical_address("https://example.com/a?id=2")
        );
    }

    #[test]
    fn markdown_item_escapes_what_would_break_the_link() {
        let item = markdown_item(&Reference {
            kind: ReferenceKind::Paper,
            title: "Lock-free [queues]".to_owned(),
            url: "https://e.com/a_(b)".to_owned(),
            author: Some("Michael, Scott".to_owned()),
            note: Some("The original algorithm".to_owned()),
            cite: None,
        });
        assert_eq!(
            item,
            "- [Lock-free \\[queues\\]](https://e.com/a_(b%29) — Michael, Scott. The original algorithm"
        );
    }

    #[test]
    fn a_reference_without_a_cite_is_untied_and_one_whose_sentence_was_rewritten_is_gone() {
        let blocks = ["Queues are fast.", "Locks are not."];
        assert_eq!(
            reference("https://e.com/a").cite_state(&blocks),
            CiteState::Untied
        );

        let mut tied = reference("https://e.com/a");
        tied.cite = Some(TextQuote {
            quote: "Locks are not.".to_owned(),
            prefix: None,
            suffix: None,
        });
        assert_eq!(
            tied.cite_state(&blocks),
            CiteState::Found {
                block: 1,
                exact: true
            }
        );
        assert_eq!(
            tied.cite_state(&["Entirely different words."]),
            CiteState::Gone
        );
    }
}
