//! Copying uploads to the backup repository and bringing them back, against a real Postgres and a small in-memory GitHub.
//! Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::extract::{Path, State};
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use genuine_dev::app::ports::StorageBackend;
use genuine_dev::infra::content_backup::{export, images};
use genuine_dev::infra::github_repo::GithubRepoClient;
use genuine_dev::infra::storage::LocalDiskStorage;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

/// The Git Data API of one repository with one branch: enough for the client to read the tree and commit to it.
#[derive(Default)]
struct Repository {
    blobs: BTreeMap<String, Vec<u8>>,
    tree: BTreeMap<String, String>,
    commits: usize,
}

type Shared = Arc<Mutex<Repository>>;

async fn read_tree(State(repo): State<Shared>) -> Json<Value> {
    let entries: Vec<Value> = repo
        .lock()
        .unwrap()
        .tree
        .iter()
        .map(|(path, sha)| json!({ "path": path, "sha": sha, "type": "blob" }))
        .collect();
    Json(json!({ "tree": entries, "truncated": false }))
}

async fn write_blob(State(repo): State<Shared>, Json(body): Json<Value>) -> Json<Value> {
    let mut repo = repo.lock().unwrap();
    let sha = format!("blob{}", repo.blobs.len());
    let bytes = STANDARD.decode(body["content"].as_str().unwrap()).unwrap();
    repo.blobs.insert(sha.clone(), bytes);
    Json(json!({ "sha": sha }))
}

async fn write_tree(State(repo): State<Shared>, Json(body): Json<Value>) -> Json<Value> {
    let mut repo = repo.lock().unwrap();
    for entry in body["tree"].as_array().unwrap() {
        repo.tree.insert(
            entry["path"].as_str().unwrap().to_owned(),
            entry["sha"].as_str().unwrap().to_owned(),
        );
    }
    repo.commits += 1;
    Json(json!({ "sha": "tree" }))
}

async fn github() -> (GithubRepoClient, Shared) {
    let repo = Shared::default();
    let app = Router::new()
        .route(
            "/repos/me/backup/git/ref/heads/main",
            get(|| async { Json(json!({ "object": { "sha": "head" } })) }),
        )
        .route(
            "/repos/me/backup/git/commits/{sha}",
            get(|| async { Json(json!({ "tree": { "sha": "tree" } })) }),
        )
        .route(
            "/repos/me/backup/git/commits",
            post(|| async { Json(json!({ "sha": "head" })) }),
        )
        .route("/repos/me/backup/git/trees/{sha}", get(read_tree))
        .route("/repos/me/backup/git/trees", post(write_tree))
        .route("/repos/me/backup/git/blobs", post(write_blob))
        .route(
            "/repos/me/backup/git/blobs/{sha}",
            get(
                |State(repo): State<Shared>, Path(sha): Path<String>| async move {
                    repo.lock().unwrap().blobs[&sha].clone()
                },
            ),
        )
        .route(
            "/repos/me/backup/git/refs/heads/main",
            patch(|| async { Json(json!({})) }),
        )
        .with_state(repo.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    (
        GithubRepoClient::with_api_base("me/backup", "token", &base).unwrap(),
        repo,
    )
}

fn empty_disk() -> LocalDiskStorage {
    LocalDiskStorage::new(std::env::temp_dir().join(Uuid::now_v7().to_string()))
}

async fn list_in_library(pool: &PgPool, url: &str) {
    sqlx::query(
        "insert into media (id, url, original_name, mime, byte_size) values ($1, $2, 'a.png', 'image/png', 3)",
    )
    .bind(Uuid::now_v7())
    .bind(url)
    .execute(pool)
    .await
    .unwrap();
}

async fn start_run(pool: &PgPool) -> Uuid {
    sqlx::query_scalar("insert into content_backup_runs (trigger) values ('manual') returning id")
        .fetch_one(pool)
        .await
        .unwrap()
}

async fn counts(pool: &PgPool, run: Uuid) -> (i32, i32, i32) {
    sqlx::query_as(
        "select images_total, images_new, images_there from content_backup_runs where id = $1",
    )
    .bind(run)
    .fetch_one(pool)
    .await
    .unwrap()
}

fn a_png() -> Vec<u8> {
    let mut png = std::io::Cursor::new(Vec::new());
    image::RgbImage::from_pixel(700, 10, image::Rgb([9, 90, 200]))
        .write_to(&mut png, image::ImageFormat::Png)
        .unwrap();
    png.into_inner()
}

#[tokio::test]
async fn only_images_the_repository_lacks_are_sent_and_a_lost_file_is_named() {
    let pool = fresh_database().await;
    let (client, repo) = github().await;
    let disk = empty_disk();
    for name in ["one.gif", "two.gif"] {
        disk.put_as(name, name.as_bytes()).await.unwrap();
        list_in_library(&pool, &format!("/uploads/{name}")).await;
    }

    let first = start_run(&pool).await;
    images::copy(&pool, &client, "main", &disk, first, Duration::ZERO)
        .await
        .unwrap();
    assert_eq!(counts(&pool, first).await, (2, 2, 2));
    assert_eq!(repo.lock().unwrap().blobs.len(), 2);

    list_in_library(&pool, "/uploads/lost.gif").await;
    let second = start_run(&pool).await;
    let error = images::copy(&pool, &client, "main", &disk, second, Duration::ZERO)
        .await
        .unwrap_err();
    assert!(error.to_string().contains("1 of the images"), "{error}");
    assert_eq!(counts(&pool, second).await, (3, 0, 2));
    assert_eq!(repo.lock().unwrap().commits, 1);
}

#[tokio::test]
async fn an_empty_server_gets_its_images_back_with_their_resized_copies_but_not_what_is_in_the_trash()
 {
    let source = fresh_database().await;
    let (client, _repo) = github().await;
    let disk = empty_disk();
    let png = a_png();
    for name in ["kept-700x10.png", "binned-700x10.png"] {
        disk.put_as(name, &png).await.unwrap();
        list_in_library(&source, &format!("/uploads/{name}")).await;
    }
    let run = start_run(&source).await;
    images::copy(&source, &client, "main", &disk, run, Duration::ZERO)
        .await
        .unwrap();
    let backup = export::snapshot(&source).await.unwrap();

    let target = fresh_database().await;
    sqlx::query(
        "insert into trash (id, kind, title, place, snapshot) values ($1, 'image', 'b', '/uploads/binned-700x10.png', '{}')",
    )
    .bind(Uuid::now_v7())
    .execute(&target)
    .await
    .unwrap();
    let new_disk = empty_disk();
    let missing = images::missing_here(&target, &client, "main", &new_disk, &backup)
        .await
        .unwrap();
    assert_eq!(missing.len(), 1);
    images::bring_back(&target, &client, &new_disk, &missing)
        .await
        .unwrap();

    assert_eq!(
        new_disk.read("kept-700x10.png").await.unwrap(),
        Some(png),
        "the original is byte for byte what was backed up"
    );
    assert!(new_disk.holds("kept-700x10-480w.webp").await.unwrap());
    let listed: Vec<String> = sqlx::query_scalar("select url from media")
        .fetch_all(&target)
        .await
        .unwrap();
    assert_eq!(listed, ["/uploads/kept-700x10.png"]);
    assert!(
        images::missing_here(&target, &client, "main", &new_disk, &backup)
            .await
            .unwrap()
            .is_empty()
    );
}
