//! A change the assistant makes and its journal row stand or fall together (docs/AGENT-PLAN.md §56), against a real Postgres:
//! when the row is refused, the thing is as it was. The packs' own tests (`assistant_undo.rs`) cover Undo itself.

mod support;

use genuine_dev::app::ports::{ChangeNote, MadeChange, MediaRepository};
use genuine_dev::domain::GuestbookNote;
use genuine_dev::infra::agent::memory::{self, Kept, Patch};
use genuine_dev::infra::agent::{journal, media_pack};
use genuine_dev::infra::guestbook::PgGuestbook;
use genuine_dev::infra::repo::PgMediaRepository;
use genuine_dev::infra::saved_views::{PgSavedViewRepository, StoredSavedView};
use genuine_dev::infra::seed_control::{self, SeedChoice};
use serde_json::json;
use uuid::Uuid;

use support::{fresh_database, stores};

/// Takes back a change nobody made, which the journal refuses.
fn refused() -> ChangeNote {
    ChangeNote::TakenBack {
        entry: Uuid::now_v7(),
        key: None,
        target: None,
    }
}

#[tokio::test]
async fn a_guestbook_note_stays_as_it_was_when_the_row_is_refused() {
    let pool = fresh_database().await;
    let book = PgGuestbook::new(pool);
    let id = book
        .add(&GuestbookNote::parse("Ada", "ada@example.org", "Lovely posts").expect("note"))
        .await
        .expect("added");
    let note = refused();

    assert!(book.approve(id, Some(&note)).await.is_err());
    assert!(!book.list_all().await.expect("all")[0].approved);
    assert!(book.remove(id, Some(&note)).await.is_err());
    let kept = book.list_all().await.expect("all").remove(0);

    book.remove(id, None).await.expect("removed");
    assert!(book.restore(&kept, Some(&note)).await.is_err());
    assert!(book.list_all().await.expect("all").is_empty());
}

#[tokio::test]
async fn a_saved_view_and_the_sample_choice_stay_as_they_were_when_the_row_is_refused() {
    let pool = fresh_database().await;
    let views = PgSavedViewRepository::new(pool.clone());
    let owner: Uuid = sqlx::query_scalar(
        "insert into users (id, username, password_hash) values ($1, 'ada', 'x') returning id",
    )
    .bind(Uuid::now_v7())
    .fetch_one(&pool)
    .await
    .expect("owner");
    let view = |query: &str| StoredSavedView {
        name: "Stale".to_owned(),
        status: "draft".to_owned(),
        query: query.to_owned(),
        sort: "updated".to_owned(),
    };
    let note = refused();
    views.save(owner, &view(""), None).await.expect("saved");

    assert!(views.save(owner, &view("wal"), Some(&note)).await.is_err());
    assert!(views.remove(owner, "stale", Some(&note)).await.is_err());
    let listed = views.list(owner, true).await.expect("listed");
    assert_eq!((listed.len(), listed[0].query.as_str()), (1, ""));

    let before = seed_control::choice(&pool).await.expect("choice");
    let other = SeedChoice {
        enabled: !before.enabled,
        ..before.clone()
    };
    assert!(
        seed_control::record_choice(&pool, &other, Some(&note))
            .await
            .is_err()
    );
    let after = seed_control::choice(&pool).await.expect("choice");
    assert_eq!(after.enabled, before.enabled);
}

#[tokio::test]
async fn a_memory_is_not_kept_or_trashed_when_the_row_is_refused() {
    let pool = fresh_database().await;
    let everywhere = genuine_dev::infra::agent::memory_scope::Scope::Everywhere;
    let kept = memory::keep_noted(
        &stores(&pool),
        &everywhere,
        "Short titles",
        false,
        None,
        |_, _| Some(refused()),
    )
    .await;
    assert!(kept.is_err());
    assert!(
        memory::list(&stores(&pool), None, false)
            .await
            .expect("list")
            .is_empty()
    );

    let Ok(Ok(Kept::New(id))) = memory::keep(&stores(&pool), "Short titles", false, None).await
    else {
        panic!("a new memory");
    };
    let trashed = Patch {
        trashed: Some(true),
        ..Patch::default()
    };
    assert!(
        memory::update_noted(&stores(&pool), id, trashed, Some(&refused()))
            .await
            .is_err()
    );
    let memory = memory::get(&stores(&pool), id)
        .await
        .expect("read")
        .expect("there");
    assert!(memory.trashed_at.is_none());
}

#[tokio::test]
async fn an_added_picture_is_journaled_as_the_library_lists_it() {
    let pool = fresh_database().await;
    let media = PgMediaRepository::new(pool.clone());
    let entry = Uuid::now_v7();
    let made = ChangeNote::Made(MadeChange {
        id: entry,
        run: Uuid::now_v7(),
        call: None,
        tool: media_pack::ADD_ATTACHED.to_owned(),
        target_kind: "media".to_owned(),
        target_id: "not known yet".to_owned(),
        before: json!({ "media": null }),
        after: json!({ "media": null }),
    });
    media
        .add("/uploads/a.png", "a.png", "image/png", 12, Some(&made))
        .await
        .expect("added");

    let row = journal::get(&pool, entry)
        .await
        .expect("read")
        .expect("a row");
    let listed = media.list().await.expect("list").remove(0);
    assert_eq!(row.target_id, "/uploads/a.png");
    let time = time::OffsetDateTime::parse(
        row.after["media"]["created_at"].as_str().expect("a time"),
        &time::format_description::well_known::Rfc3339,
    );
    assert_eq!(time.expect("a time"), listed.created_at);

    assert!(
        media
            .add("/uploads/b.png", "b.png", "image/png", 12, Some(&refused()))
            .await
            .is_err()
    );
    assert_eq!(media.list().await.expect("list").len(), 1);
}
