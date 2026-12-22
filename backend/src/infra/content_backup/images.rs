//! The uploads in a backup: copied to the repository's `images/` folder, and brought back from it.
//!
//! Only originals are copied; the resized copies are remade when an image comes back. A file name is never reused, so a
//! name the repository already has is a file it already has, and nothing is ever removed from it.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::time::Duration;

use render::uploads::UploadImage;
use serde::Deserialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::StorageBackend;
use crate::domain::media_settings::MediaSettings;
use crate::error::AppError;
use crate::infra::github_repo::{FileChange, GithubRepoClient};
use crate::infra::images;
use crate::infra::storage::{LocalDiskStorage, upload_file_name};

/// Where images live in the repository and in the zip.
pub const IMAGES_DIR: &str = "images/";

/// GitHub allows about 500 uploads an hour to one account; what is left goes with the next run.
const MOST_PER_RUN: usize = 400;
const MOST_PER_COMMIT: usize = 20;
/// GitHub asks for a second between writes, and refuses for a while when they come faster.
pub const PACE: Duration = Duration::from_secs(1);

/// Sends the images the repository does not have yet, a few per commit, noting how far it is on the run's row.
pub async fn copy(
    pool: &PgPool,
    client: &GithubRepoClient,
    branch: &str,
    uploads: &LocalDiskStorage,
    run_id: Uuid,
    pace: Duration,
) -> Result<(), AppError> {
    let listed = names_in_library(pool).await?;
    let held = client.files_under(branch, IMAGES_DIR).await?;
    let is_held = |name: &str| held.contains_key(&format!("{IMAGES_DIR}{name}"));
    let mut there = listed.iter().filter(|name| is_held(name)).count();
    let mut sent = 0;
    let mut gone = 0;
    note_progress(pool, run_id, listed.len(), sent, there).await?;

    let wanted: Vec<&String> = listed
        .iter()
        .filter(|name| !is_held(name))
        .take(MOST_PER_RUN)
        .collect();
    let message = format!("Back up images {}", OffsetDateTime::now_utc().date());
    for (index, batch) in wanted.chunks(MOST_PER_COMMIT).enumerate() {
        if index > 0 {
            tokio::time::sleep(pace * MOST_PER_COMMIT as u32).await;
        }
        let mut files = Vec::with_capacity(batch.len());
        for name in batch {
            match uploads.read(name).await? {
                Some(bytes) => files.push(FileChange {
                    path: format!("{IMAGES_DIR}{name}"),
                    content: Some(bytes),
                }),
                None => gone += 1,
            }
        }
        client.commit_changes(branch, &message, &files).await?;
        sent += files.len();
        there += files.len();
        note_progress(pool, run_id, listed.len(), sent, there).await?;
    }
    if gone > 0 {
        return Err(AppError::Validation(format!(
            "{gone} of the images in the library are not on the server's disk"
        )));
    }
    Ok(())
}

async fn names_in_library(pool: &PgPool) -> Result<Vec<String>, AppError> {
    let urls: Vec<String> = sqlx::query_scalar("select url from media order by created_at, url")
        .fetch_all(pool)
        .await?;
    Ok(urls
        .iter()
        .filter_map(|url| upload_file_name(url))
        .map(str::to_owned)
        .collect())
}

/// Every image of the library as its path in an export and its file on this disk.
pub async fn on_disk(pool: &PgPool) -> Result<Vec<(String, PathBuf)>, AppError> {
    let uploads = super::uploads();
    names_in_library(pool)
        .await?
        .into_iter()
        .map(|name| Ok((format!("{IMAGES_DIR}{name}"), uploads.path_of(&name)?)))
        .collect()
}

async fn note_progress(
    pool: &PgPool,
    run_id: Uuid,
    total: usize,
    sent: usize,
    there: usize,
) -> Result<(), AppError> {
    sqlx::query(
        "update content_backup_runs set images_total = $2, images_new = $3, images_there = $4 where id = $1",
    )
    .bind(run_id)
    .bind(total as i32)
    .bind(sent as i32)
    .bind(there as i32)
    .execute(pool)
    .await?;
    Ok(())
}

/// One upload as `content/media.json` lists it.
#[derive(Debug, Clone, Deserialize)]
pub struct ListedImage {
    url: String,
    original_name: String,
    mime: String,
    byte_size: i64,
    #[serde(with = "time::serde::iso8601")]
    created_at: OffsetDateTime,
}

/// An image the backup lists and holds that this server lacks.
#[derive(Debug, Clone)]
pub struct MissingImage {
    listed: ListedImage,
    blob_sha: String,
}

/// What a restore would bring back: images the backup's own list names, minus those on this disk or in the Trash.
pub async fn missing_here(
    pool: &PgPool,
    client: &GithubRepoClient,
    branch: &str,
    uploads: &LocalDiskStorage,
    files: &BTreeMap<String, Vec<u8>>,
) -> Result<Vec<MissingImage>, AppError> {
    let listed: Vec<ListedImage> = files
        .get("content/media.json")
        .map(|bytes| serde_json::from_slice(bytes))
        .transpose()
        .map_err(|err| AppError::Validation(format!("content/media.json: {err}")))?
        .unwrap_or_default();
    let mut held = client.files_under(branch, IMAGES_DIR).await?;
    let trashed: BTreeSet<String> =
        sqlx::query_scalar("select place from trash where kind = 'image'")
            .fetch_all(pool)
            .await?
            .into_iter()
            .collect();
    let mut missing = Vec::new();
    for image in listed {
        let Some(name) = upload_file_name(&image.url) else {
            continue;
        };
        let Some(blob_sha) = held.remove(&format!("{IMAGES_DIR}{name}")) else {
            continue;
        };
        if trashed.contains(&image.url) || uploads.holds(name).await? {
            continue;
        }
        missing.push(MissingImage {
            listed: image,
            blob_sha,
        });
    }
    Ok(missing)
}

/// Puts each image back under its own address with its resized copies, and back in the library.
pub async fn bring_back(
    pool: &PgPool,
    client: &GithubRepoClient,
    uploads: &LocalDiskStorage,
    missing: &[MissingImage],
) -> Result<(), AppError> {
    for MissingImage { listed, blob_sha } in missing {
        let Some(name) = upload_file_name(&listed.url) else {
            continue;
        };
        let bytes = client.read_blob(blob_sha).await?;
        put_back(uploads, name, bytes).await?;
        sqlx::query(
            "insert into media (id, url, original_name, mime, byte_size, created_at) values ($1, $2, $3, $4, $5, $6)
             on conflict (url) do nothing",
        )
        .bind(Uuid::now_v7())
        .bind(&listed.url)
        .bind(&listed.original_name)
        .bind(&listed.mime)
        .bind(listed.byte_size)
        .bind(listed.created_at)
        .execute(pool)
        .await?;
    }
    Ok(())
}

async fn put_back(uploads: &LocalDiskStorage, name: &str, bytes: Vec<u8>) -> Result<(), AppError> {
    uploads.put_as(name, &bytes).await?;
    let Some(image) = UploadImage::parse(name).filter(|i| images::is_processable(i.extension))
    else {
        return Ok(());
    };
    let extension = image.extension.to_owned();
    // The stored original is already what the owner's settings made of it, so the defaults, which leave it alone, apply.
    let processed = tokio::task::spawn_blocking(move || {
        images::process(&bytes, &extension, &MediaSettings::default())
    })
    .await
    .map_err(|_| AppError::Validation("image processing was interrupted".to_owned()))??;
    uploads.put_copies(&image, &processed).await
}
