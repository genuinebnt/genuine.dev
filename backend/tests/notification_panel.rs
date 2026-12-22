//! What the notifications panel reads: the words behind a held comment, the warnings that clear once dealt with
//! elsewhere, the paged history and the post that goes out next. Uses `TEST_DATABASE_SERVER_URL` like `related_posts.rs`.

mod support;

use genuine_dev::app::ports::NotificationRepository;
use genuine_dev::infra::notifications::PgNotificationRepository;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn document(pool: &PgPool, slug: &str, status: &str, days_from_now: i32) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at, scheduled_at)
         values ($1, $2, 'post', $2, 'body', '<p>body</p>', $3,
                 case when $3 = 'published' then now() end,
                 case when $3 = 'scheduled' then now() + make_interval(days => $4) end)",
    )
    .bind(id)
    .bind(slug)
    .bind(status)
    .bind(days_from_now)
    .execute(pool)
    .await
    .expect("document");
    id
}

async fn deploy(pool: &PgPool, ok: bool, minutes_ago: i32) {
    sqlx::query(
        "insert into deploys (id, sha, started_at, finished_at, ok)
         values ($1, 'abc', now() - make_interval(mins => $2), now() - make_interval(mins => $2), $3)",
    )
    .bind(Uuid::now_v7())
    .bind(minutes_ago)
    .bind(ok)
    .execute(pool)
    .await
    .expect("deploy");
}

/// Comments moved to GitHub: a row about one of the old ones has nothing left to act on, while a row about a comment on
/// GitHub, which names no stored subject, waits to be read.
#[tokio::test]
async fn a_row_about_a_comment_from_before_github_clears_by_itself() {
    let pool = fresh_database().await;
    let repo = PgNotificationRepository::new(pool.clone());
    let old = repo
        .insert(
            "comment",
            "Bo commented",
            "Waiting",
            Some("/admin/comments"),
            Some("queue"),
        )
        .await
        .expect("old");
    repo.set_subject(old, Uuid::now_v7())
        .await
        .expect("subject");
    let new = repo
        .insert("comment", "ana commented", "Nice", None, Some("queue"))
        .await
        .expect("new");

    repo.settle().await.expect("settle");

    let settled = repo.get(old).await.expect("row");
    assert!(settled.read_at.is_some() && settled.resolved_at.is_some());
    assert_eq!(settled.href, None, "its queue is gone");
    assert!(repo.get(new).await.expect("row").resolved_at.is_none());
    assert_eq!(repo.count_unread().await.expect("count"), 1);
}

#[tokio::test]
async fn a_failed_deploy_clears_only_when_a_later_one_goes_through() {
    let pool = fresh_database().await;
    let repo = PgNotificationRepository::new(pool.clone());
    deploy(&pool, true, 60).await;
    let id = repo
        .insert("deploy_failed", "A deploy failed", "", None, None)
        .await
        .expect("notification");

    repo.settle().await.expect("settle");
    assert!(
        repo.get(id).await.expect("row").resolved_at.is_none(),
        "the earlier success does not count"
    );

    deploy(&pool, true, -1).await;
    repo.settle().await.expect("settle again");
    assert!(repo.get(id).await.expect("row").resolved_at.is_some());
}

#[tokio::test]
async fn the_list_keeps_every_unread_one_and_history_pages_back_through_the_read_ones() {
    let pool = fresh_database().await;
    let repo = PgNotificationRepository::new(pool.clone());
    let mut read = Vec::new();
    for title in ["oldest", "older", "newest"] {
        read.push(
            repo.insert("published", title, "", None, None)
                .await
                .expect("read one"),
        );
    }
    repo.mark_all_read().await.expect("read them");
    for title in ["waiting one", "waiting two"] {
        repo.insert("comment", title, "", None, None)
            .await
            .expect("unread one");
    }

    let titles = |rows: Vec<genuine_dev::app::ports::NotificationRow>| {
        rows.into_iter().map(|row| row.title).collect::<Vec<_>>()
    };
    assert_eq!(
        titles(repo.list(1).await.expect("list")),
        ["waiting two", "waiting one", "newest"]
    );
    assert_eq!(
        titles(repo.history(None, 2).await.expect("first page")),
        ["newest", "older"]
    );
    assert_eq!(
        titles(repo.history(Some(read[1]), 2).await.expect("next page")),
        ["oldest"]
    );
}

#[tokio::test]
async fn the_next_post_out_is_the_soonest_one_still_waiting() {
    let pool = fresh_database().await;
    let repo = PgNotificationRepository::new(pool.clone());
    assert!(repo.next_scheduled().await.expect("none").is_none());

    document(&pool, "later", "scheduled", 9).await;
    document(&pool, "sooner", "scheduled", 2).await;
    document(&pool, "out-already", "published", 0).await;

    let next = repo.next_scheduled().await.expect("next").expect("one");
    assert_eq!(next.slug, "sooner");
}

#[tokio::test]
async fn a_snoozed_notification_is_out_of_the_bell_until_its_time() {
    let pool = fresh_database().await;
    let repo = PgNotificationRepository::new(pool.clone());
    let id = repo
        .insert("backup_failed", "a", "x", None, None)
        .await
        .expect("insert");
    let tomorrow = time::OffsetDateTime::now_utc() + time::Duration::days(1);

    repo.snooze(&[id], Some(tomorrow)).await.expect("snooze");
    assert_eq!(repo.count_unread().await.expect("count"), 0);
    assert!(repo.list(10).await.expect("list").is_empty());
    repo.mark_all_read().await.expect("clear");
    assert!(!repo.wake_snoozed().await.expect("too early"));

    sqlx::query("update notifications set snoozed_until = now() - interval '1 second'")
        .execute(&pool)
        .await
        .expect("time passes");
    assert_eq!(
        repo.count_unread().await.expect("count"),
        1,
        "back, and still unread"
    );
    assert!(repo.wake_snoozed().await.expect("woken"));
    assert!(!repo.wake_snoozed().await.expect("once"));
}
