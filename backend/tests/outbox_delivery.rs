//! What happens to an email between being queued and being sent, against a real Postgres: a post is mailed to a reader
//! once, nothing goes to someone who left, and an email that is given up on is reported and can be tried again.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use std::sync::Mutex;

use genuine_dev::app::ports::{
    CommentRepository, ContentRepository, Email, Mailer, NewComment, SubscriberRepository,
};
use genuine_dev::domain::{Lifecycle, Slug};
use genuine_dev::error::AppError;
use genuine_dev::infra::newsletter::{Audience, audience, enqueue_new_post};
use genuine_dev::infra::notifications::NotificationHub;
use genuine_dev::infra::outbox::{self, drain};
use genuine_dev::infra::repo::{PgCommentRepository, PgContentRepository};
use genuine_dev::infra::subscriber_list::{self, ListFilter};
use genuine_dev::infra::subscribers::PgSubscriberRepository;
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

/// Keeps who was mailed, or refuses everything.
#[derive(Default)]
struct FakeMailer {
    refuses: bool,
    sent_to: Mutex<Vec<String>>,
}

impl FakeMailer {
    fn refusing() -> Self {
        Self {
            refuses: true,
            ..Self::default()
        }
    }

    fn sent_to(&self) -> Vec<String> {
        let mut sent = self.sent_to.lock().expect("lock").clone();
        sent.sort();
        sent
    }
}

impl Mailer for FakeMailer {
    async fn send(&self, email: &Email) -> Result<(), AppError> {
        if self.refuses {
            return Err(AppError::Mail("mailbox unavailable".to_owned()));
        }
        self.sent_to.lock().expect("lock").push(email.to.clone());
        Ok(())
    }
}

async fn published_post(pool: &PgPool, slug: &str) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at)
         values ($1, $2, 'post', 'Queues', 'body', '<p>body</p>', 'published', now() - interval '90 days')",
    )
    .bind(id)
    .bind(slug)
    .execute(pool)
    .await
    .expect("post");
    id
}

/// A confirmed subscriber to every post; the token their emails carry.
async fn subscribe(pool: &PgPool, email: &str) -> String {
    let token = Uuid::now_v7().to_string();
    sqlx::query(
        "insert into subscribers (id, email, status, token, all_posts) values ($1, $2, 'confirmed', $3, true)",
    )
    .bind(Uuid::now_v7())
    .bind(email)
    .bind(&token)
    .execute(pool)
    .await
    .expect("subscriber");
    token
}

async fn count(pool: &PgPool, sql: &'static str) -> i64 {
    sqlx::query_scalar(sql)
        .fetch_one(pool)
        .await
        .expect("count")
}

/// Uses up every attempt of everything queued.
async fn fail_until_given_up(pool: &PgPool, hub: &NotificationHub) {
    for _ in 0..6 {
        sqlx::query("update outbox set next_attempt_at = now()")
            .execute(pool)
            .await
            .expect("due now");
        drain(pool, &FakeMailer::refusing(), hub)
            .await
            .expect("drain");
    }
}

#[tokio::test]
async fn publishing_a_post_again_mails_only_readers_who_never_got_it() {
    let pool = fresh_database().await;
    let hub = NotificationHub::new();
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    let mailer = FakeMailer::default();

    enqueue_new_post(&pool, "queues").await;
    drain(&pool, &mailer, &hub).await.unwrap();
    subscribe(&pool, "bo@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    drain(&pool, &mailer, &hub).await.unwrap();

    assert_eq!(mailer.sent_to(), ["ana@example.com", "bo@example.com"]);
}

#[tokio::test]
async fn a_renamed_post_is_still_the_same_post_and_a_new_one_at_its_old_address_is_not() {
    let pool = fresh_database().await;
    let first = published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    enqueue_new_post(&pool, "queues").await;

    sqlx::query("update documents set slug = 'job-queues' where id = $1")
        .bind(first)
        .execute(&pool)
        .await
        .unwrap();
    enqueue_new_post(&pool, "job-queues").await;
    assert_eq!(count(&pool, "select count(*) from outbox").await, 1);

    published_post(&pool, "queues").await;
    enqueue_new_post(&pool, "queues").await;
    assert_eq!(count(&pool, "select count(*) from outbox").await, 2);
}

#[tokio::test]
async fn an_email_queued_before_posts_kept_their_id_still_counts_as_sent() {
    let pool = fresh_database().await;
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    sqlx::query(
        "insert into outbox (id, aggregate_id, event_type, payload, published_at)
         values ($1, $2, 'newsletter.new_post', $3, now())",
    )
    .bind(Uuid::now_v7())
    .bind(Uuid::now_v7())
    .bind(serde_json::json!({ "to": "ana@example.com", "token": "t", "slug": "queues", "title": "Queues" }))
    .execute(&pool)
    .await
    .unwrap();

    enqueue_new_post(&pool, "queues").await;

    assert_eq!(count(&pool, "select count(*) from outbox").await, 1);
}

#[tokio::test]
async fn a_post_taken_down_before_its_email_went_out_is_not_mailed() {
    let pool = fresh_database().await;
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    sqlx::query("update documents set status = 'draft', published_at = null")
        .execute(&pool)
        .await
        .unwrap();

    let mailer = FakeMailer::default();
    drain(&pool, &mailer, &NotificationHub::new())
        .await
        .unwrap();

    assert!(mailer.sent_to().is_empty());
    // Not kept as sent either, so publishing it for real still mails them.
    assert_eq!(count(&pool, "select count(*) from outbox").await, 0);
}

#[tokio::test]
async fn unsubscribing_drops_what_is_queued_and_erases_the_address_from_what_was_sent() {
    let pool = fresh_database().await;
    let hub = NotificationHub::new();
    published_post(&pool, "queues").await;
    let ana = subscribe(&pool, "ana@example.com").await;
    subscribe(&pool, "bo@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    drain(&pool, &FakeMailer::default(), &hub).await.unwrap();
    published_post(&pool, "locks").await;
    enqueue_new_post(&pool, "locks").await;

    assert!(
        PgSubscriberRepository::new(pool.clone())
            .unsubscribe(&ana)
            .await
            .unwrap()
    );

    assert_eq!(
        count(
            &pool,
            "select count(*) from outbox where payload::text like '%ana@example.com%'"
        )
        .await,
        0
    );
    // The first issue still counts two readers.
    assert_eq!(
        count(
            &pool,
            "select count(*) from outbox where published_at is not null"
        )
        .await,
        2
    );
    let mailer = FakeMailer::default();
    drain(&pool, &mailer, &hub).await.unwrap();
    assert_eq!(mailer.sent_to(), ["bo@example.com"]);
}

#[tokio::test]
async fn an_email_to_someone_no_longer_on_the_list_is_dropped_when_its_turn_comes() {
    let pool = fresh_database().await;
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    sqlx::query("delete from subscribers")
        .execute(&pool)
        .await
        .unwrap();

    let mailer = FakeMailer::default();
    drain(&pool, &mailer, &NotificationHub::new())
        .await
        .unwrap();

    assert!(mailer.sent_to().is_empty());
}

#[tokio::test]
async fn the_confirmation_and_the_welcome_still_go_out() {
    let pool = fresh_database().await;
    let hub = NotificationHub::new();
    let subscribers = PgSubscriberRepository::new(pool.clone());
    let mailer = FakeMailer::default();

    let (token, _) = subscribers.subscribe("ana@example.com").await.unwrap();
    drain(&pool, &mailer, &hub).await.unwrap();
    assert_eq!(mailer.sent_to().len(), 1);

    subscribers.confirm(&token).await.unwrap();
    drain(&pool, &mailer, &hub).await.unwrap();
    assert_eq!(mailer.sent_to().len(), 2);
}

#[tokio::test]
async fn stopping_a_reply_alert_erases_the_address_from_its_emails() {
    let pool = fresh_database().await;
    let post = published_post(&pool, "queues").await;
    let comments = PgCommentRepository::new(pool.clone());
    let mailer = FakeMailer::default();
    comments
        .insert(
            post,
            &NewComment {
                name: "Ana",
                body: "Question",
                parent_id: None,
                held: false,
                by_owner: false,
                notify_email: Some("ana@example.com"),
            },
        )
        .await
        .unwrap()
        .ok()
        .unwrap();
    drain(&pool, &mailer, &NotificationHub::new())
        .await
        .unwrap();
    assert_eq!(mailer.sent_to(), ["ana@example.com"]);

    let token: Uuid = sqlx::query_scalar("select notify_token from comments")
        .fetch_one(&pool)
        .await
        .unwrap();
    comments.stop_reply_alert(token).await.unwrap();

    assert_eq!(
        count(
            &pool,
            "select count(*) from outbox where payload::text like '%ana@example.com%'"
        )
        .await,
        0
    );
}

#[tokio::test]
async fn giving_up_tells_the_owner_once_and_retry_sends_the_email() {
    let pool = fresh_database().await;
    let hub = NotificationHub::new();
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    subscribe(&pool, "bo@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    assert!(outbox::failed(&pool).await.unwrap().is_empty());

    fail_until_given_up(&pool, &hub).await;

    let told: Vec<(String, String)> =
        sqlx::query_as("select title, body from notifications where kind = 'email_failed'")
            .fetch_all(&pool)
            .await
            .unwrap();
    assert_eq!(told.len(), 1, "one for the whole issue: {told:?}");
    assert_eq!(told[0].0, "2 emails could not be sent");
    assert!(!told[0].1.contains('@'));

    let failed = outbox::failed(&pool).await.unwrap();
    assert_eq!(failed.len(), 2);
    assert_eq!(failed[0].about.as_deref(), Some("Queues"));
    assert!(
        failed[0]
            .reason
            .as_deref()
            .unwrap()
            .contains("mailbox unavailable")
    );

    let ids: Vec<Uuid> = failed.iter().map(|email| email.id).collect();
    assert_eq!(outbox::retry(&pool, &ids).await.unwrap(), 2);
    assert!(outbox::failed(&pool).await.unwrap().is_empty());
    let mailer = FakeMailer::default();
    drain(&pool, &mailer, &hub).await.unwrap();
    assert_eq!(mailer.sent_to(), ["ana@example.com", "bo@example.com"]);
}

#[tokio::test]
async fn retry_leaves_an_email_that_was_already_sent_alone() {
    let pool = fresh_database().await;
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    drain(&pool, &FakeMailer::default(), &NotificationHub::new())
        .await
        .unwrap();
    let ids: Vec<Uuid> = sqlx::query_scalar("select id from outbox")
        .fetch_all(&pool)
        .await
        .unwrap();

    assert_eq!(outbox::retry(&pool, &ids).await.unwrap(), 0);
}

#[tokio::test]
async fn putting_a_post_back_is_not_announced_as_a_publication_but_publishing_it_is() {
    let pool = fresh_database().await;
    published_post(&pool, "queues").await;
    let content = PgContentRepository::new(pool.clone());
    let slug = Slug::parse("queues").unwrap();
    let live = content.get_by_slug(&slug).await.unwrap().unwrap();
    let mut draft = live.clone();
    draft.lifecycle = Lifecycle::Draft;
    let announced = "select count(*) from domain_events where kind = 'post.published'";

    content.upsert(&draft).await.unwrap();
    content.put_back(&live, None).await.unwrap();
    let back = content.get_by_slug(&slug).await.unwrap().unwrap();
    assert_eq!(back.published_at(), live.published_at());
    assert_eq!(count(&pool, announced).await, 0);

    content.upsert(&draft).await.unwrap();
    content.upsert(&live).await.unwrap();
    assert_eq!(count(&pool, announced).await, 1);
}

#[tokio::test]
async fn the_publish_question_counts_each_reader_once_and_leaves_out_who_already_has_the_post() {
    let pool = fresh_database().await;
    let slugs = ["queues".to_owned(), "stacks".to_owned()];
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    subscribe(&pool, "bo@example.com").await;

    // Ana has the post already; Bo joined since.
    let one = audience(&pool, &slugs[..1]).await.expect("audience");
    assert_eq!(
        one,
        Audience {
            readers: 1,
            emailed_before: 1,
            ..Audience::default()
        }
    );

    // A second post reaches both, and Bo, who gets two, is still one reader.
    published_post(&pool, "stacks").await;
    let both = audience(&pool, &slugs).await.expect("audience");
    assert_eq!(
        both,
        Audience {
            readers: 2,
            ..Audience::default()
        }
    );

    sqlx::query("update documents set metadata = '{\"notify\": false}' where slug = 'stacks'")
        .execute(&pool)
        .await
        .expect("switch off");
    let off = audience(&pool, &slugs[1..]).await.expect("audience");
    assert_eq!(
        off,
        Audience {
            switched_off: 1,
            ..Audience::default()
        }
    );
}

#[tokio::test]
async fn the_owner_finds_one_reader_in_the_list_and_removing_them_erases_their_address() {
    let pool = fresh_database().await;
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    subscribe(&pool, "bo@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    drain(&pool, &FakeMailer::default(), &NotificationHub::new())
        .await
        .expect("drain");

    let find = |text: &str, confirmed| ListFilter {
        find: text.to_owned(),
        confirmed,
    };
    let (found, matching) = subscriber_list::list(&pool, &find("ANA", None), Some(50), 0)
        .await
        .expect("list");
    assert_eq!(matching, 1);
    assert_eq!(found[0].gets, "Every post");
    let (waiting, _) = subscriber_list::list(&pool, &find("", Some(false)), Some(50), 0)
        .await
        .expect("list");
    assert!(waiting.is_empty());

    assert!(
        subscriber_list::remove(&pool, found[0].id)
            .await
            .expect("remove")
    );
    assert!(
        !subscriber_list::remove(&pool, found[0].id)
            .await
            .expect("already gone")
    );
    assert_eq!(
        count(
            &pool,
            "select count(*) from outbox where payload::text like '%ana@%'"
        )
        .await,
        0
    );
    // What was sent still counts both.
    let sent = subscriber_list::sent_log(&pool, 10).await.expect("sent");
    assert_eq!((sent.len(), sent[0].sent, sent[0].failed), (1, 2, 0));
    assert_eq!(sent[0].title.as_deref(), Some("Queues"));
}

#[tokio::test]
async fn the_sent_list_counts_what_was_given_up_on() {
    let pool = fresh_database().await;
    published_post(&pool, "queues").await;
    subscribe(&pool, "ana@example.com").await;
    enqueue_new_post(&pool, "queues").await;
    fail_until_given_up(&pool, &NotificationHub::new()).await;

    let sent = subscriber_list::sent_log(&pool, 10).await.expect("sent");
    assert_eq!((sent[0].sent, sent[0].failed, sent[0].waiting), (0, 1, 0));
}
