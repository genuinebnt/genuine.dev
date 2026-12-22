//! Where the media library says a picture is shown, against a real Postgres. Uses `TEST_DATABASE_SERVER_URL` like the
//! other database tests.

mod support;

use genuine_dev::app::ports::MediaRepository;
use genuine_dev::infra::image_uses::uses_of;
use genuine_dev::infra::repo::PgMediaRepository;
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

async fn page(pool: &PgPool, title: &str, body: &str, cover: Option<&str>) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, cover_image)
         values ($1, lower($2), 'post', $2, $3, '', $4)",
    )
    .bind(id)
    .bind(title)
    .bind(body)
    .bind(cover)
    .execute(pool)
    .await
    .expect("page");
    id
}

#[tokio::test]
async fn a_picture_only_an_older_version_shows_is_not_unused_and_says_so() {
    let pool = fresh_database().await;
    let media = PgMediaRepository::new(pool.clone());
    for name in ["shown-9x9.png", "old-9x9.png", "spare-9x9.png"] {
        media
            .insert(&format!("/uploads/{name}"), name, "image/png", 1)
            .await
            .expect("upload");
    }
    let raft = page(
        &pool,
        "Raft",
        "Words.\n\n![Terms](/uploads/shown-9x9.png).",
        Some("/uploads/shown-9x9.png"),
    )
    .await;
    page(&pool, "Paxos", "![](/uploads/shown-9x9.png)", None).await;
    sqlx::query(
        "insert into document_revisions (id, document_id, title, status, body_markdown) values ($1, $2, 'Raft', 'draft', '![](/uploads/old-9x9.png)')",
    )
    .bind(Uuid::now_v7())
    .bind(raft)
    .execute(&pool)
    .await
    .expect("revision");

    let mut listed: Vec<(String, i64, bool)> = media
        .list()
        .await
        .expect("list")
        .into_iter()
        .map(|asset| (asset.original_name, asset.places, asset.unused))
        .collect();
    listed.sort();
    assert_eq!(
        listed,
        [
            ("old-9x9.png".to_owned(), 0, false),
            ("shown-9x9.png".to_owned(), 2, false),
            ("spare-9x9.png".to_owned(), 0, true),
        ]
    );

    let said = |uses: Vec<genuine_dev::infra::image_uses::ImageUse>| {
        uses.into_iter()
            .map(|found| format!("{}: {}", found.title, found.at))
            .collect::<Vec<_>>()
    };
    assert_eq!(
        said(
            uses_of(&pool, "/uploads/shown-9x9.png")
                .await
                .expect("uses")
        ),
        [
            "Paxos: block 1, no alt text",
            "Raft: block 2, with alt text; cover image"
        ]
    );
    assert_eq!(
        said(uses_of(&pool, "/uploads/old-9x9.png").await.expect("uses")),
        ["Raft: only in older versions"]
    );
}
