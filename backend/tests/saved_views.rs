//! The Library's saved views behind the assistant's `library.save_view` and its Undo (docs/AGENT-PLAN.md §60 T2): the list
//! the assistant reads includes views the Library hides, and a removal is by name in any case. Uses
//! `TEST_DATABASE_SERVER_URL` like `media_restore.rs`.

mod support;

use genuine_dev::infra::saved_views::{PgSavedViewRepository, StoredSavedView};
use uuid::Uuid;

use support::fresh_database;

fn view(name: &str) -> StoredSavedView {
    StoredSavedView {
        name: name.to_owned(),
        status: "draft".to_owned(),
        query: String::new(),
        sort: "updated".to_owned(),
    }
}

#[tokio::test]
async fn the_assistants_list_includes_hidden_views_and_a_removal_ignores_case() {
    let pool = fresh_database().await;
    let owner = Uuid::now_v7();
    sqlx::query("insert into users (id, username, password_hash) values ($1, 'owner', 'x')")
        .bind(owner)
        .execute(&pool)
        .await
        .expect("owner");
    let views = PgSavedViewRepository::new(pool);
    for number in 1..=10 {
        views
            .save(owner, &view(&format!("View {number}")), None)
            .await
            .expect("saved");
    }

    assert_eq!(views.list(owner, false).await.expect("shown").len(), 8);
    assert_eq!(views.list(owner, true).await.expect("all").len(), 10);

    assert!(views.remove(owner, "view 1", None).await.expect("removed"));
    assert!(!views.remove(owner, "view 1", None).await.expect("again"));
    assert_eq!(views.list(owner, true).await.expect("all").len(), 9);
}
