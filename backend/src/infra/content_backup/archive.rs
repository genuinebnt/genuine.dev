//! The backup's files as one zip, for the owner who wants a copy on their own disk instead of (or
//! as well as) the GitHub repository.

use std::collections::BTreeMap;
use std::io::{Cursor, Write};

use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::error::AppError;

/// Packs `files` (repository path → bytes) into a deflated zip, paths unchanged so the archive
/// unpacks to the same `content/` tree the repository holds.
pub fn zip_files(files: &BTreeMap<String, Vec<u8>>) -> Result<Vec<u8>, AppError> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    for (path, bytes) in files {
        zip.start_file(path, options)
            .map_err(std::io::Error::from)?;
        zip.write_all(bytes)?;
    }
    let cursor = zip.finish().map_err(std::io::Error::from)?;
    Ok(cursor.into_inner())
}

#[cfg(test)]
mod tests {
    use std::io::Read;

    use zip::ZipArchive;

    use super::*;

    #[test]
    fn every_file_unpacks_to_the_path_and_bytes_it_went_in_with() {
        let files = BTreeMap::from([
            ("content/posts/a.md".to_owned(), b"# A".to_vec()),
            ("content/manifest.json".to_owned(), b"{}".to_vec()),
        ]);
        let mut archive = ZipArchive::new(Cursor::new(zip_files(&files).unwrap())).unwrap();
        assert_eq!(archive.len(), 2);
        let mut text = String::new();
        archive
            .by_name("content/posts/a.md")
            .unwrap()
            .read_to_string(&mut text)
            .unwrap();
        assert_eq!(text, "# A");
    }
}
