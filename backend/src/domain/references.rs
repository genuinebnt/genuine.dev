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
        })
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
fn youtube_video_id(url: &Url) -> Option<String> {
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
    fn markdown_item_escapes_what_would_break_the_link() {
        let item = markdown_item(&Reference {
            kind: ReferenceKind::Paper,
            title: "Lock-free [queues]".to_owned(),
            url: "https://e.com/a_(b)".to_owned(),
            author: Some("Michael, Scott".to_owned()),
            note: Some("The original algorithm".to_owned()),
        });
        assert_eq!(
            item,
            "- [Lock-free \\[queues\\]](https://e.com/a_(b%29) — Michael, Scott. The original algorithm"
        );
    }
}
