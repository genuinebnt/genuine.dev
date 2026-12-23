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
use crate::infra::images::ProcessedImage;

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
        let path = self.path_of(file_name)?;
        tokio::fs::create_dir_all(&self.root).await?;
        tokio::fs::write(path, bytes).await?;
        Ok(format!("/uploads/{file_name}"))
    }
}

/// The folder inside the upload root where shelved uploads wait. It starts with a dot, so `upload_file_name` can never name
/// it and the web server refuses to serve it.
pub(crate) const SHELF_DIR: &str = ".shelf";

/// An upload's file and every resized copy the image pipeline made for it.
fn files_of(name: &str) -> Vec<String> {
    let mut files = vec![name.to_owned()];
    if let Some(image) = UploadImage::parse(name) {
        for width in image.variant_widths() {
            for format in VARIANT_FORMATS {
                files.push(image.variant_file_name(width, format));
            }
        }
        files.push(image.placeholder_file_name());
    }
    files
}

impl LocalDiskStorage {
    /// An upload's bytes, or `None` when its file is not on this disk.
    pub async fn read(&self, name: &str) -> Result<Option<Vec<u8>>, AppError> {
        match tokio::fs::read(self.path_of(name)?).await {
            Ok(bytes) => Ok(Some(bytes)),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error.into()),
        }
    }

    pub async fn holds(&self, name: &str) -> Result<bool, AppError> {
        Ok(tokio::fs::try_exists(self.path_of(name)?).await?)
    }

    /// Whether `url` names an upload whose file is gone, so a page showing it shows a broken picture. A picture hosted
    /// elsewhere is not ours to judge and counts as there.
    pub async fn lost(&self, url: &str) -> Result<bool, AppError> {
        match upload_file_name(url) {
            Some(name) => Ok(!self.holds(name).await?),
            None => Ok(false),
        }
    }

    /// Where the file named `name` is, for a caller that reads it itself.
    pub fn path_of(&self, name: &str) -> Result<PathBuf, AppError> {
        let url = format!("/uploads/{name}");
        let name = upload_file_name(&url)
            .ok_or_else(|| AppError::Validation("not an upload file name".to_owned()))?;
        Ok(self.root.join(name))
    }

    /// Stores the resized copies and the placeholder the image pipeline made of `original`.
    pub async fn put_copies(
        &self,
        original: &UploadImage<'_>,
        processed: &ProcessedImage,
    ) -> Result<(), AppError> {
        for variant in &processed.variants {
            let name = original.variant_file_name(variant.width, variant.format);
            self.put_as(&name, &variant.bytes).await?;
        }
        self.put_as(&original.placeholder_file_name(), &processed.placeholder)
            .await?;
        Ok(())
    }

    /// Takes an upload off the web without deleting it: its file and copies move to a shelf named after it, so
    /// [`Self::unshelve`] can put them back byte for byte. A file that is not on disk is skipped.
    pub async fn shelve(&self, url: &str) -> Result<(), AppError> {
        let name = upload_file_name(url)
            .ok_or_else(|| AppError::Validation("not an upload path".to_owned()))?;
        let shelf = self.root.join(SHELF_DIR).join(name);
        tokio::fs::create_dir_all(&shelf).await?;
        for file in files_of(name) {
            move_if_present(&self.root.join(&file), &shelf.join(&file)).await?;
        }
        Ok(())
    }

    /// Puts a shelved upload back where it was served. `false` when nothing is shelved under that name.
    pub async fn unshelve(&self, url: &str) -> Result<bool, AppError> {
        let name = upload_file_name(url)
            .ok_or_else(|| AppError::Validation("not an upload path".to_owned()))?;
        let shelf = self.root.join(SHELF_DIR).join(name);
        if !tokio::fs::try_exists(&shelf).await? {
            return Ok(false);
        }
        for file in files_of(name) {
            move_if_present(&shelf.join(&file), &self.root.join(&file)).await?;
        }
        tokio::fs::remove_dir(&shelf).await?;
        Ok(true)
    }

    /// Deletes a shelved upload for good. Nothing on the shelf under that name is fine.
    pub async fn clear_shelf(&self, url: &str) -> Result<(), AppError> {
        let name = upload_file_name(url)
            .ok_or_else(|| AppError::Validation("not an upload path".to_owned()))?;
        match tokio::fs::remove_dir_all(self.root.join(SHELF_DIR).join(name)).await {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    }

    /// Deletes shelves older than `keep`, the ones no Trash entry accounts for included (a file shelved before there was
    /// a Trash). Returns how many were deleted.
    pub async fn purge_shelves(&self, keep: std::time::Duration) -> Result<u64, AppError> {
        let mut shelves = match tokio::fs::read_dir(self.root.join(SHELF_DIR)).await {
            Ok(shelves) => shelves,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(0),
            Err(error) => return Err(error.into()),
        };
        let mut purged = 0;
        while let Some(shelf) = shelves.next_entry().await? {
            let shelved_for = shelf
                .metadata()
                .await?
                .modified()?
                .elapsed()
                .unwrap_or_default();
            if shelved_for > keep {
                tokio::fs::remove_dir_all(shelf.path()).await?;
                purged += 1;
            }
        }
        Ok(purged)
    }
}

async fn move_if_present(from: &std::path::Path, to: &std::path::Path) -> Result<(), AppError> {
    match tokio::fs::rename(from, to).await {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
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
    async fn only_an_upload_whose_file_is_gone_is_lost() {
        let root = std::env::temp_dir().join(format!("storage-test-{}", uuid::Uuid::now_v7()));
        let storage = LocalDiskStorage::new(&root);
        let kept = storage.put_as("kept.png", b"k").await.unwrap();

        assert!(!storage.lost(&kept).await.unwrap());
        assert!(storage.lost("/uploads/gone.png").await.unwrap());
        assert!(!storage.lost("https://example.com/a.png").await.unwrap());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn a_shelved_upload_leaves_the_web_root_and_comes_back_whole() {
        let root = std::env::temp_dir().join(format!("storage-test-{}", uuid::Uuid::now_v7()));
        let storage = LocalDiskStorage::new(&root);
        let original = storage.put_as("a-1000x500.png", b"o").await.unwrap();
        storage.put_as("a-1000x500-480w.webp", b"c").await.unwrap();

        storage.shelve(&original).await.unwrap();
        assert!(!root.join("a-1000x500.png").exists());
        assert!(!root.join("a-1000x500-480w.webp").exists());

        assert!(storage.unshelve(&original).await.unwrap());
        assert_eq!(std::fs::read(root.join("a-1000x500.png")).unwrap(), b"o");
        assert_eq!(
            std::fs::read(root.join("a-1000x500-480w.webp")).unwrap(),
            b"c"
        );
        assert!(!storage.unshelve(&original).await.unwrap());
        tokio::fs::remove_dir_all(&root).await.unwrap();
    }

    #[tokio::test]
    async fn only_shelves_older_than_the_keep_time_are_purged() {
        let root = std::env::temp_dir().join(format!("storage-test-{}", uuid::Uuid::now_v7()));
        let storage = LocalDiskStorage::new(&root);
        let url = storage.put_as("b.png", b"o").await.unwrap();
        storage.shelve(&url).await.unwrap();

        assert_eq!(
            storage
                .purge_shelves(std::time::Duration::from_secs(3600))
                .await
                .unwrap(),
            0
        );
        assert_eq!(
            storage
                .purge_shelves(std::time::Duration::ZERO)
                .await
                .unwrap(),
            1
        );
        assert!(!storage.unshelve(&url).await.unwrap());
        tokio::fs::remove_dir_all(&root).await.unwrap();
    }

    #[tokio::test]
    async fn a_cleared_shelf_cannot_be_put_back_and_clearing_it_twice_is_fine() {
        let root = std::env::temp_dir().join(format!("storage-test-{}", uuid::Uuid::now_v7()));
        let storage = LocalDiskStorage::new(&root);
        let url = storage.put_as("c.png", b"o").await.unwrap();
        storage.shelve(&url).await.unwrap();

        storage.clear_shelf(&url).await.unwrap();
        storage.clear_shelf(&url).await.unwrap();
        assert!(!storage.unshelve(&url).await.unwrap());
        tokio::fs::remove_dir_all(&root).await.unwrap();
    }
}
