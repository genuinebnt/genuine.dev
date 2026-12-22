//! A file the owner hands the assistant: what kinds there are, how large each may be, and how a kind is told from the bytes
//! (never from the name or what the browser claims).

use crate::domain::DomainError;

/// The most files one message carries.
pub const MAX_FILES_PER_MESSAGE: usize = 6;
/// The most bytes of pictures and PDFs one model call is sent. Providers cap a request near 20 MB, and the bytes grow by a
/// third on the way.
pub const MAX_SHOWN_BYTES: usize = 12 * 1024 * 1024;
/// The most bytes of text files one model call is sent, about 30 thousand tokens.
pub const MAX_TEXT_BYTES_PER_CALL: usize = 120_000;

/// The largest file of any kind.
pub const MAX_FILE_BYTES: usize = MAX_PDF_BYTES;

const MAX_PICTURE_BYTES: usize = 5 * 1024 * 1024;
const MAX_PDF_BYTES: usize = 10 * 1024 * 1024;
const MAX_TEXT_BYTES: usize = 100_000;
const MAX_NAME_CHARS: usize = 120;

/// A checked file.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AttachedFile {
    pub name: String,
    pub kind: FileKind,
    pub content: Vec<u8>,
}

/// What a file is, as far as the assistant is concerned.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileKind {
    Png,
    Jpeg,
    Webp,
    Gif,
    Pdf,
    /// Any UTF-8 text: notes, data, code.
    Text,
}

impl FileKind {
    /// What `content` is; `None` for anything the assistant is not given.
    pub fn sniff(content: &[u8]) -> Option<Self> {
        if content.starts_with(b"\x89PNG\r\n\x1a\n") {
            Some(Self::Png)
        } else if content.starts_with(b"\xff\xd8\xff") {
            Some(Self::Jpeg)
        } else if content.starts_with(b"RIFF") && content.get(8..12) == Some(b"WEBP") {
            Some(Self::Webp)
        } else if content.starts_with(b"GIF87a") || content.starts_with(b"GIF89a") {
            Some(Self::Gif)
        } else if content.starts_with(b"%PDF-") {
            Some(Self::Pdf)
        } else {
            let text = std::str::from_utf8(content).ok()?;
            (!text.contains('\0')).then_some(Self::Text)
        }
    }

    pub fn media_type(self) -> &'static str {
        match self {
            Self::Png => "image/png",
            Self::Jpeg => "image/jpeg",
            Self::Webp => "image/webp",
            Self::Gif => "image/gif",
            Self::Pdf => "application/pdf",
            Self::Text => "text/plain",
        }
    }

    pub fn is_picture(self) -> bool {
        matches!(self, Self::Png | Self::Jpeg | Self::Webp | Self::Gif)
    }

    fn max_bytes(self) -> usize {
        match self {
            Self::Pdf => MAX_PDF_BYTES,
            Self::Text => MAX_TEXT_BYTES,
            _ => MAX_PICTURE_BYTES,
        }
    }
}

impl AttachedFile {
    /// Checks a file the owner chose: its kind, its size, and a name fit to be shown.
    pub fn parse(name: &str, content: Vec<u8>) -> Result<Self, DomainError> {
        let name = clean_name(name);
        if content.is_empty() {
            return Err(DomainError::Validation(format!("{name} is empty")));
        }
        let kind = FileKind::sniff(&content).ok_or_else(|| {
            DomainError::Validation(format!(
                "{name} is not a picture (PNG, JPEG, WebP, GIF), a PDF or a text file"
            ))
        })?;
        let max = kind.max_bytes();
        if content.len() > max {
            let limit = if max >= 1024 * 1024 {
                format!("{} MB", max / (1024 * 1024))
            } else {
                format!("{} KB", max / 1000)
            };
            return Err(DomainError::Validation(format!(
                "{name} is larger than {limit}. Attach the part that matters"
            )));
        }
        Ok(Self {
            name,
            kind,
            content,
        })
    }
}

/// The file's own name, with no path, control characters or quotes: it is put in front of the model beside the content.
fn clean_name(raw: &str) -> String {
    let own = raw.rsplit(['/', '\\']).next().unwrap_or(raw);
    let kept: String = own
        .chars()
        .filter(|c| !c.is_control() && !matches!(c, '"' | '<' | '>'))
        .take(MAX_NAME_CHARS)
        .collect();
    match kept.trim() {
        "" => "untitled".to_owned(),
        name => name.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_kind_comes_from_the_bytes_and_not_from_the_name() {
        let file = AttachedFile::parse("notes.txt", b"%PDF-1.7 ...".to_vec()).unwrap();
        assert_eq!(file.kind, FileKind::Pdf);
        assert!(AttachedFile::parse("photo.png", vec![0, 159, 146, 150]).is_err());
        assert!(AttachedFile::parse("tool.txt", b"MZ\0\0binary".to_vec()).is_err());
    }

    #[test]
    fn a_text_file_past_its_limit_is_refused_with_the_limit() {
        let error = AttachedFile::parse("log.txt", vec![b'a'; MAX_TEXT_BYTES + 1]).unwrap_err();
        assert!(error.to_string().contains("100 KB"), "{error}");
        assert!(AttachedFile::parse("log.txt", vec![b'a'; MAX_TEXT_BYTES]).is_ok());
    }

    #[test]
    fn a_name_cannot_close_the_label_it_is_shown_in() {
        let file = AttachedFile::parse("../a\"</file>\n.md", b"hi".to_vec()).unwrap();
        assert_eq!(file.name, "file.md");
        assert_eq!(clean_name("  "), "untitled");
    }
}
