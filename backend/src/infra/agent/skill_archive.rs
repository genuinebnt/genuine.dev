//! Skills in and out as zip archives, in the agentskills.io layout: one folder per skill, holding its `SKILL.md`
//! (docs/AGENT-PLAN.md §59).
//!
//! An archive can come from anywhere, so it is read under bounds and never written to disk: a size cap on the file, a cap on
//! entries, a cap on what each entry and the whole archive may expand to (measured as bytes are read, not as the header
//! claims), and no entry whose path could leave its folder. Only `SKILL.md` files are read; everything else in a skill's folder
//! is counted and left alone.

use std::io::{Cursor, Read, Write};

use agent_spec::skill::{MAX_SKILL_BYTES, Skill};
use zip::write::SimpleFileOptions;

/// The largest archive that is opened.
pub const MAX_ARCHIVE_BYTES: usize = 2 * 1024 * 1024;
/// The most entries an archive may hold, files and folders together.
const MAX_ENTRIES: usize = 256;
/// The most the `SKILL.md` files of one archive may expand to.
const MAX_TOTAL_BYTES: usize = 1024 * 1024;

/// Why an archive was not read.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ArchiveError {
    #[error("the archive is over {} KiB", MAX_ARCHIVE_BYTES / 1024)]
    TooLarge,
    #[error("the archive holds more than {MAX_ENTRIES} entries")]
    TooManyEntries,
    #[error("`{0}` expands to more than a skill may weigh")]
    EntryTooLarge(String),
    #[error("the skills in the archive expand to more than {} KiB together", MAX_TOTAL_BYTES / 1024)]
    TooMuchText,
    #[error("`{0}` is a path that could leave its folder")]
    UnsafePath(String),
    #[error("`{0}` is not text")]
    NotText(String),
    #[error("the file is not a zip archive that could be read: {0}")]
    Unreadable(String),
}

/// One `SKILL.md` found in an archive.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Found {
    /// The folder it sat in; empty for a `SKILL.md` at the top.
    pub folder: String,
    pub text: String,
}

/// Whether `bytes` start like a zip archive.
pub fn looks_like_zip(bytes: &[u8]) -> bool {
    bytes.starts_with(b"PK\x03\x04")
}

/// Every `SKILL.md` in `bytes`, with the folder it sat in. Other files are ignored.
pub fn skills_from_zip(bytes: &[u8]) -> Result<Vec<Found>, ArchiveError> {
    if bytes.len() > MAX_ARCHIVE_BYTES {
        return Err(ArchiveError::TooLarge);
    }
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes))
        .map_err(|error| ArchiveError::Unreadable(error.to_string()))?;
    if archive.len() > MAX_ENTRIES {
        return Err(ArchiveError::TooManyEntries);
    }
    let mut found = Vec::new();
    let mut total = 0;
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| ArchiveError::Unreadable(error.to_string()))?;
        let name = String::from_utf8_lossy(entry.name_raw()).into_owned();
        // `enclosed_name` is None for an absolute path or one that climbs out with `..`.
        let Some(path) = entry.enclosed_name() else {
            return Err(ArchiveError::UnsafePath(name));
        };
        // `enclosed_name` drops a leading `/` rather than refusing it, so an absolute path is refused here.
        if entry.is_symlink() || name.contains('\\') || name.starts_with('/') {
            return Err(ArchiveError::UnsafePath(name));
        }
        if entry.is_dir() || path.file_name().is_none_or(|file| file != "SKILL.md") {
            continue;
        }
        let folder = path
            .parent()
            .map(|parent| parent.to_string_lossy().into_owned())
            .unwrap_or_default();
        let mut text = String::new();
        // One byte over the cap is enough to know it is too big, and a header that lies about its size cannot get past this.
        let read = entry
            .by_ref()
            .take(MAX_SKILL_BYTES as u64 + 1)
            .read_to_string(&mut text)
            .map_err(|_| ArchiveError::NotText(name.clone()))?;
        if read > MAX_SKILL_BYTES {
            return Err(ArchiveError::EntryTooLarge(name));
        }
        total += read;
        if total > MAX_TOTAL_BYTES {
            return Err(ArchiveError::TooMuchText);
        }
        found.push(Found { folder, text });
    }
    Ok(found)
}

/// `skills` as an archive: `<name>/SKILL.md` for each, in the agentskills.io format.
pub fn zip_of(skills: &[Skill]) -> Result<Vec<u8>, ArchiveError> {
    let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    for skill in skills {
        writer
            .start_file(format!("{}/SKILL.md", skill.name), options)
            .map_err(|error| ArchiveError::Unreadable(error.to_string()))?;
        writer
            .write_all(skill.to_agentskills().as_bytes())
            .map_err(|error| ArchiveError::Unreadable(error.to_string()))?;
    }
    writer
        .finish()
        .map(Cursor::into_inner)
        .map_err(|error| ArchiveError::Unreadable(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SKILL: &str = "---\nname: voice\ndescription: Keep it plain.\n---\n# Voice\n\n## Verification\nRead it aloud.\n";

    fn archive(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let options = SimpleFileOptions::default();
        for (name, content) in entries {
            writer.start_file(*name, options).expect("start");
            writer.write_all(content).expect("write");
        }
        writer.finish().expect("finish").into_inner()
    }

    #[test]
    fn a_skill_exported_to_an_archive_is_found_in_it_with_its_folder() {
        let skill = Skill::parse(SKILL).expect("a skill");
        let bytes = zip_of(std::slice::from_ref(&skill)).expect("zipped");
        let found = skills_from_zip(&bytes).expect("read");
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].folder, "voice");
        assert_eq!(Skill::parse(&found[0].text).expect("parses").name, "voice");
    }

    #[test]
    fn files_beside_a_skill_are_ignored_not_read() {
        let bytes = archive(&[
            ("voice/SKILL.md", SKILL.as_bytes()),
            ("voice/scripts/run.sh", b"rm -rf /"),
            ("README.md", b"hello"),
        ]);
        assert_eq!(skills_from_zip(&bytes).expect("read").len(), 1);
    }

    #[test]
    fn a_path_that_climbs_out_or_starts_at_the_root_is_refused() {
        for name in ["../escape/SKILL.md", "/etc/SKILL.md", "a/../../b/SKILL.md"] {
            let bytes = archive(&[(name, SKILL.as_bytes())]);
            assert!(
                matches!(skills_from_zip(&bytes), Err(ArchiveError::UnsafePath(_))),
                "{name} must be refused"
            );
        }
    }

    #[test]
    fn a_skill_that_expands_past_the_cap_is_refused_even_though_it_compresses_small() {
        let huge = "a".repeat(MAX_SKILL_BYTES * 8);
        let bytes = archive(&[("big/SKILL.md", huge.as_bytes())]);
        assert!(bytes.len() < MAX_ARCHIVE_BYTES);
        assert!(matches!(
            skills_from_zip(&bytes),
            Err(ArchiveError::EntryTooLarge(_))
        ));
    }

    #[test]
    fn too_many_entries_and_a_file_that_is_not_an_archive_are_refused() {
        let names: Vec<String> = (0..=MAX_ENTRIES).map(|n| format!("f{n}/x.txt")).collect();
        let entries: Vec<(&str, &[u8])> = names
            .iter()
            .map(|name| (name.as_str(), &b"x"[..]))
            .collect();
        assert_eq!(
            skills_from_zip(&archive(&entries)),
            Err(ArchiveError::TooManyEntries)
        );
        assert!(matches!(
            skills_from_zip(b"not a zip at all"),
            Err(ArchiveError::Unreadable(_))
        ));
        assert!(!looks_like_zip(b"---\nname: x"));
    }
}
