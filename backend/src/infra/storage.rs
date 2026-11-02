//! Local-disk implementation of the `StorageBackend` port.
//!
//! Files are written under a configured root and served back at `/uploads/<name>`.
//! Filenames are random (uuid v7) so uploads never collide and the public path
//! leaks nothing about the original file.

use std::path::PathBuf;

use render::uploads::{UploadImage, VARIANT_FORMATS};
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
        self.put_as(&format!("{}.{extension}", Uuid::now_v7()), bytes)
            .await
    }

    async fn put_as(&self, file_name: &str, bytes: &[u8]) -> Result<String, AppError> {
        let url = format!("/uploads/{file_name}");
        let name = upload_file_name(&url)
            .ok_or_else(|| AppError::Validation("not an upload file name".to_owned()))?;
        tokio::fs::create_dir_all(&self.root).await?;
        tokio::fs::write(self.root.join(name), bytes).await?;
        Ok(url)
    }

    async fn delete(&self, url: &str) -> Result<(), AppError> {
        let name = upload_file_name(url)
            .ok_or_else(|| AppError::Validation("not an upload path".to_owned()))?;
        self.remove_if_present(name).await?;
        if let Some(image) = UploadImage::parse(name) {
            for width in image.variant_widths() {
                for format in VARIANT_FORMATS {
                    self.remove_if_present(&image.variant_file_name(width, format))
                        .await?;
                }
            }
            self.remove_if_present(&image.placeholder_file_name())
                .await?;
        }
        Ok(())
    }
}

impl LocalDiskStorage {
    async fn remove_if_present(&self, name: &str) -> Result<(), AppError> {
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
pub(crate) fn upload_file_name(url: &str) -> Option<&str> {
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
    use super::{LocalDiskStorage, upload_file_name};
    use crate::app::ports::StorageBackend;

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

    #[tokio::test]
    async fn deleting_an_upload_removes_its_resized_copies() {
        let root = std::env::temp_dir().join(format!("storage-test-{}", uuid::Uuid::now_v7()));
        let storage = LocalDiskStorage::new(&root);
        let original = storage.put_as("a-1000x500.png", b"o").await.unwrap();
        for copy in [
            "a-1000x500-480w.avif",
            "a-1000x500-480w.webp",
            "a-1000x500-960w.avif",
            "a-1000x500-960w.webp",
            "a-1000x500-lqip.webp",
        ] {
            storage.put_as(copy, b"c").await.unwrap();
        }

        storage.delete(&original).await.unwrap();

        let mut left = tokio::fs::read_dir(&root).await.unwrap();
        assert!(left.next_entry().await.unwrap().is_none());
        tokio::fs::remove_dir_all(&root).await.unwrap();
    }
}
