//! Finished EPUB books, kept so a popular one is made once.
//!
//! Making a book draws every diagram in it, which takes up to a second of processor time on a small server. Books are made
//! one at a time off the async workers, and the finished file is served to everyone until its text changes.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::body::Bytes;
use book::Book;
use moka::future::Cache;
use tokio::sync::Semaphore;

use crate::error::AppError;
use crate::infra::cache::CacheMemory;
use crate::infra::storage::LocalDiskStorage;

/// What the kept books may weigh together, in an API that is held to 256 MB.
const KEPT_BYTES: u64 = 24 * 1024 * 1024;
const KEPT_FOR: Duration = Duration::from_secs(6 * 60 * 60);

#[derive(Clone)]
pub struct BookShelf {
    finished: Cache<String, Bytes>,
    making: Arc<Semaphore>,
}

impl Default for BookShelf {
    fn default() -> Self {
        Self {
            finished: Cache::builder()
                .max_capacity(KEPT_BYTES)
                .weigher(|_, book: &Bytes| u32::try_from(book.len()).unwrap_or(u32::MAX))
                .time_to_live(KEPT_FOR)
                .build(),
            making: Arc::new(Semaphore::new(1)),
        }
    }
}

impl BookShelf {
    /// What the kept books weigh together, and what they may.
    pub fn memory(&self) -> CacheMemory {
        CacheMemory {
            bytes: self.finished.weighted_size(),
            limit: KEPT_BYTES,
        }
    }

    /// The book kept under `key`, or the one `describe` makes now. The key has to change whenever the book would. Readers
    /// who ask for the same book at once wait for the one that is being made.
    pub async fn get_or_make(
        &self,
        key: String,
        describe: impl FnOnce() -> Book,
    ) -> Result<Bytes, AppError> {
        let made = async {
            let _turn = self.making.acquire().await.map_err(std::io::Error::other)?;
            let mut book = describe();
            book.uploads = uploads_in(&book).await;
            let bytes = tokio::task::spawn_blocking(move || book::build(&book))
                .await
                .map_err(std::io::Error::other)?
                .map_err(std::io::Error::other)?;
            Ok::<_, AppError>(Bytes::from(bytes))
        };
        self.finished
            .try_get_with(key, made)
            .await
            .map_err(|error| AppError::Io(std::io::Error::other(error)))
    }
}

/// The uploaded images the book's chapters show. One whose file is gone is left out, and the book says what it showed.
async fn uploads_in(book: &Book) -> HashMap<String, Vec<u8>> {
    let storage = LocalDiskStorage::new(crate::config::upload_dir());
    let mut uploads = HashMap::new();
    for name in book
        .chapters
        .iter()
        .flat_map(|chapter| book::upload_names(&chapter.body_html))
    {
        match storage.read(&name).await {
            Ok(Some(bytes)) => {
                uploads.insert(name, bytes);
            }
            Ok(None) => tracing::warn!(name, "an image of a book has no file"),
            Err(error) => tracing::warn!(name, %error, "an image of a book could not be read"),
        }
    }
    uploads
}
