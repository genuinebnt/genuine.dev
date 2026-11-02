//! The on-disk shape of a backup: one Markdown file per document and a few JSON files for
//! the collections around them.
//!
//! Front matter is pretty-printed JSON between `---` fences. JSON is valid YAML, so static
//! site generators and editors read it, and it round-trips every field without a YAML writer.
//! Keys are sorted and the body is written verbatim, so the same content always produces the
//! same bytes and an unchanged site makes no commit.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use time::OffsetDateTime;

use crate::error::AppError;

/// Bumped when the layout changes in a way an older importer cannot read.
pub const FORMAT_VERSION: u32 = 1;
pub const CONTENT_DIR: &str = "content/";

const FENCE: &str = "---\n";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SeriesReference {
    pub slug: String,
    pub name: String,
    pub part: i32,
    pub label: Option<String>,
}

/// Everything about a document except its body, which follows the front matter as Markdown.
/// Keys are sorted when written.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FrontMatter {
    pub slug: String,
    pub kind: String,
    pub title: String,
    pub summary: Option<String>,
    pub status: String,
    #[serde(default, with = "time::serde::rfc3339::option")]
    pub published_at: Option<OffsetDateTime>,
    #[serde(default, with = "time::serde::rfc3339::option")]
    pub scheduled_at: Option<OffsetDateTime>,
    pub cover_image: Option<String>,
    pub series: Option<SeriesReference>,
    pub metadata: Value,
}

/// The folder a kind of document lives in, so a backup reads like the site's own sections.
pub fn directory_for(kind: &str) -> &'static str {
    match kind {
        "wiki" => "wiki",
        "til" => "til",
        "page" => "pages",
        _ => "posts",
    }
}

pub fn document_path(kind: &str, slug: &str) -> String {
    format!("{CONTENT_DIR}{}/{slug}.md", directory_for(kind))
}

pub fn render_document(
    front_matter: &FrontMatter,
    body_markdown: &str,
) -> Result<Vec<u8>, AppError> {
    let mut value = serde_json::to_value(front_matter)
        .map_err(|err| AppError::Validation(format!("could not encode front matter: {err}")))?;
    value = canonical(value);
    let json = serde_json::to_string_pretty(&value)
        .map_err(|err| AppError::Validation(format!("could not encode front matter: {err}")))?;
    Ok(format!("{FENCE}{json}\n{FENCE}{body_markdown}").into_bytes())
}

pub fn parse_document(bytes: &[u8]) -> Result<(FrontMatter, String), AppError> {
    let text = std::str::from_utf8(bytes)
        .map_err(|_| AppError::Validation("file is not valid UTF-8".to_owned()))?;
    let rest = text
        .strip_prefix(FENCE)
        .ok_or_else(|| AppError::Validation("file does not start with front matter".to_owned()))?;
    let closing = format!("\n{FENCE}");
    let end = rest
        .find(&closing)
        .ok_or_else(|| AppError::Validation("front matter is not closed with ---".to_owned()))?;
    let front_matter = serde_json::from_str(&rest[..end])
        .map_err(|err| AppError::Validation(format!("front matter is not valid: {err}")))?;
    Ok((front_matter, rest[end + closing.len()..].to_owned()))
}

/// Pretty JSON for a collection file, with keys sorted.
pub fn render_json(value: Value) -> Result<Vec<u8>, AppError> {
    let mut text = serde_json::to_string_pretty(&canonical(value))
        .map_err(|err| AppError::Validation(format!("could not encode backup file: {err}")))?;
    text.push('\n');
    Ok(text.into_bytes())
}

/// Objects rebuilt with sorted keys, whatever order the source map keeps.
fn canonical(value: Value) -> Value {
    match value {
        Value::Object(map) => {
            let sorted: std::collections::BTreeMap<String, Value> =
                map.into_iter().map(|(k, v)| (k, canonical(v))).collect();
            Value::Object(sorted.into_iter().collect())
        }
        Value::Array(items) => Value::Array(items.into_iter().map(canonical).collect()),
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn sample() -> FrontMatter {
        FrontMatter {
            slug: "lock-free-queue".to_owned(),
            kind: "post".to_owned(),
            title: "A \"lock-free\" queue".to_owned(),
            summary: Some("CAS & ABA".to_owned()),
            status: "published".to_owned(),
            published_at: Some(OffsetDateTime::from_unix_timestamp(1_762_000_000).unwrap()),
            scheduled_at: None,
            cover_image: None,
            series: Some(SeriesReference {
                slug: "lock-free".to_owned(),
                name: "Lock-free".to_owned(),
                part: 2,
                label: None,
            }),
            metadata: json!({ "topic": "rust", "tags": ["rust"], "a": { "z": 1, "b": 2 } }),
        }
    }

    #[test]
    fn a_document_survives_a_write_and_read() {
        let body = "# Heading\n\n---\n\nA rule above, and a trailing newline.\n";
        let file = render_document(&sample(), body).unwrap();
        let (front_matter, read_body) = parse_document(&file).unwrap();
        assert_eq!(front_matter, sample());
        assert_eq!(read_body, body);
    }

    #[test]
    fn a_body_that_looks_like_front_matter_is_not_mistaken_for_it() {
        let body = "---\n{\"slug\": \"fake\"}\n---\ntext";
        let file = render_document(&sample(), body).unwrap();
        let (front_matter, read_body) = parse_document(&file).unwrap();
        assert_eq!(front_matter.slug, "lock-free-queue");
        assert_eq!(read_body, body);
    }

    #[test]
    fn the_same_content_is_written_to_the_same_bytes() {
        let first = render_document(&sample(), "body").unwrap();
        let second = render_document(&sample(), "body").unwrap();
        assert_eq!(first, second);
        let text = String::from_utf8(first).unwrap();
        assert!(text.find("\"a\"").unwrap() < text.find("\"slug\"").unwrap());
        assert!(text.find("\"b\": 2").unwrap() < text.find("\"z\": 1").unwrap());
    }

    #[test]
    fn rejects_a_file_without_front_matter() {
        assert!(parse_document(b"# Just markdown").is_err());
        assert!(parse_document(b"---\n{\"slug\": \"x\"}\nno closing fence").is_err());
    }

    #[test]
    fn documents_sort_into_their_section_folder() {
        assert_eq!(document_path("wiki", "queues"), "content/wiki/queues.md");
        assert_eq!(document_path("post", "a"), "content/posts/a.md");
        assert_eq!(document_path("til", "b"), "content/til/b.md");
        assert_eq!(document_path("page", "c"), "content/pages/c.md");
    }
}
