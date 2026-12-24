//! The library row behind the Undo of `media.delete` (docs/AGENT-PLAN.md §60 T3): a removed upload comes back with its
//! original time, once. Uses `TEST_DATABASE_SERVER_URL` like `moderation_restore.rs`.

mod support;

use genuine_dev::app::ports::MediaRepository;
use genuine_dev::infra::repo::PgMediaRepository;
use time::macros::datetime;

use support::fresh_database;

#[tokio::test]
async fn a_removed_upload_comes_back_with_its_old_time_and_only_once() {
    let pool = fresh_database().await;
    let media = PgMediaRepository::new(pool);
    let uploaded = datetime!(2026-12-01 10:00 UTC);
    assert!(
        media
            .restore(
                "/uploads/a-100x50.png",
                "diagram.png",
                "image/png",
                4096,
                uploaded,
                None,
            )
            .await
            .expect("restored")
    );

    let listed = media.list().await.expect("list");
    assert_eq!(listed.len(), 1);
    assert_eq!(
        (
            listed[0].original_name.as_str(),
            listed[0].byte_size,
            listed[0].created_at
        ),
        ("diagram.png", 4096, uploaded),
        "the same row, uploaded when it was"
    );
    assert!(
        !media
            .restore(
                "/uploads/a-100x50.png",
                "other.png",
                "image/png",
                1,
                uploaded,
                None,
            )
            .await
            .expect("twice"),
        "an address already in the library is never overwritten"
    );
    assert_eq!(
        media.list().await.expect("list")[0].original_name,
        "diagram.png"
    );
}
