//! The editor's reference Health answers (docs/AGENT-PLAN.md §65.1, R4): a dead address comes with the Wayback copy
//! kept for it, a live one with none, and a remembered "no copy" is not asked about again within the week. Everything
//! is answered from stored rows, so nothing leaves the machine. Uses `TEST_DATABASE_SERVER_URL`.

mod support;

use genuine_dev::infra::health::reference_health;
use genuine_dev::infra::linkcheck::{LinkChecker, LinkState};

use support::fresh_database;

const GONE_WITH_COPY: &str = "https://aturon.github.io/blog/";
const GONE_NO_COPY: &str = "https://example.com/old-post";
const FINE: &str = "https://doc.rust-lang.org/nomicon/";

#[tokio::test]
async fn a_dead_address_carries_its_stored_copy_and_a_live_one_does_not() {
    let pool = fresh_database().await;
    for (url, status) in [(GONE_WITH_COPY, 404), (GONE_NO_COPY, 410), (FINE, 200)] {
        sqlx::query("insert into link_checks (url, status, outcome, checked_at) values ($1, $2, 'reached', now())")
            .bind(url)
            .bind(status)
            .execute(&pool)
            .await
            .expect("link check stored");
    }
    sqlx::query("insert into reference_archives (url, archived_url, archived_at, checked_at) values ($1, 'https://web.archive.org/web/20230514093011/https://aturon.github.io/blog/', '2023-05-14T09:30:11Z', now())")
        .bind(GONE_WITH_COPY)
        .execute(&pool)
        .await
        .expect("copy stored");
    sqlx::query("insert into reference_archives (url, checked_at) values ($1, now())")
        .bind(GONE_NO_COPY)
        .execute(&pool)
        .await
        .expect("no-copy answer stored");

    let checker = LinkChecker::new("https://example.dev".to_owned());
    let urls: Vec<String> = [FINE, GONE_NO_COPY, GONE_WITH_COPY]
        .map(str::to_owned)
        .to_vec();
    let answers = reference_health(&pool, &checker, &urls)
        .await
        .expect("health");

    let answer = |url: &str| {
        answers
            .iter()
            .find(|answer| answer.url == url)
            .expect("answered")
    };
    assert_eq!(answer(FINE).state, LinkState::Fine);
    assert!(answer(FINE).archive.is_none());
    assert_eq!(answer(GONE_NO_COPY).state, LinkState::Broken);
    assert!(answer(GONE_NO_COPY).archive.is_none());
    let copy = answer(GONE_WITH_COPY).archive.as_ref().expect("a copy");
    assert!(copy.url.starts_with("https://web.archive.org/web/2023"));
    assert_eq!(copy.taken.year(), 2023);
}
