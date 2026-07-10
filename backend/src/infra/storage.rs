//! Local-disk implementation of the `StorageBackend` port.
//!
//! Files are written under a configured root and served back at `/uploads/<name>`.
//! Filenames are random (uuid v7) so uploads never collide and the public path
//! leaks nothing about the original file.

use std::path::PathBuf;

use uuid::Uuid;

use crate::app::ports::StorageBackend;
use crate::error::AppError;

pub struct LocalDiskStorage {
    root: PathBuf,
}

impl LocalDiskStorage {
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }
}

impl StorageBackend for LocalDiskStorage {
    async fn put(&self, bytes: &[u8], extension: &str) -> Result<String, AppError> {
        let name = format!("{}.{extension}", Uuid::now_v7());
        tokio::fs::create_dir_all(&self.root).await?;
        tokio::fs::write(self.root.join(&name), bytes).await?;
        Ok(format!("/uploads/{name}"))
    }

    async fn delete(&self, url: &str) -> Result<(), AppError> {
        let name = upload_file_name(url)
            .ok_or_else(|| AppError::Validation("not an upload path".to_owned()))?;
        match tokio::fs::remove_file(self.root.join(name)).await {
            Ok(()) => Ok(()),
            // The database row is the source of truth; a file that's already gone
            // must not block removing its record.
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(err) => Err(err.into()),
        }
    }
}

/// The bare filename inside `/uploads/`, or `None` for anything else.
///
/// This is the path-traversal guard: the caller-supplied URL must be exactly one
/// segment under `/uploads/`, so `..` and nested paths can never escape the storage
/// root and unlink an arbitrary file.
fn upload_file_name(url: &str) -> Option<&str> {
    let name = url.strip_prefix("/uploads/")?;
    let hostile = name.is_empty()
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || name.starts_with('.');
    (!hostile).then_some(name)
}

#[cfg(test)]
mod tests {
    use super::upload_file_name;

    #[test]
    fn accepts_a_plain_upload_filename() {
        assert_eq!(upload_file_name("/uploads/abc.png"), Some("abc.png"));
    }

    #[test]
    fn rejects_paths_that_escape_the_upload_root() {
        for hostile in [
            "/uploads/../../etc/passwd",
            "/uploads/..",
            "/uploads/nested/file.png",
            "/uploads/",
            "/uploads/.env",
            "/etc/passwd",
            "uploads/abc.png",
        ] {
            assert_eq!(upload_file_name(hostile), None, "should reject {hostile}");
        }
    }
}
