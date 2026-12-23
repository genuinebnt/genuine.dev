//! The writing checker as the server runs it: a second copy of the program that ends by itself.

use std::path::PathBuf;
use std::time::Duration;

use genuine_dev::infra::grammar::CheckProfile;
use genuine_dev::infra::grammar_worker::GrammarWorker;

const TYPO: &str = "I have a sentance here.\nAnd \"quotes\" on a second line.";

fn worker(idle: Duration) -> GrammarWorker {
    GrammarWorker::new(PathBuf::from(env!("CARGO_BIN_EXE_genuine-dev")), idle)
}

async fn fixes(worker: &GrammarWorker, profile: CheckProfile) -> Vec<Option<String>> {
    worker
        .check_prose(TYPO.to_owned(), profile)
        .await
        .expect("checked")
        .into_iter()
        .map(|issue| issue.fix)
        .collect()
}

#[tokio::test]
async fn the_checker_answers_from_its_own_process_and_is_gone_after_a_quiet_while() {
    let worker = worker(Duration::from_millis(300));
    assert_eq!(worker.process_id().await, None);

    let found = fixes(&worker, CheckProfile::default()).await;
    let own_words = CheckProfile {
        extra_words: vec!["sentance".to_owned()],
        ..CheckProfile::default()
    };
    let first = worker.process_id().await.expect("running");
    let known = fixes(&worker, own_words).await;

    assert_eq!(found, [Some("sentence".to_owned())]);
    assert!(known.is_empty(), "{known:?}");
    assert_eq!(worker.process_id().await, Some(first));
    tokio::time::sleep(Duration::from_millis(600)).await;
    assert_eq!(worker.process_id().await, None);
    assert_eq!(fixes(&worker, CheckProfile::default()).await.len(), 1);
}

/// What the system does when the container is out of memory.
#[tokio::test]
async fn a_checker_that_was_killed_is_replaced_without_the_writer_noticing() {
    let worker = worker(Duration::from_secs(60));
    fixes(&worker, CheckProfile::default()).await;
    let first = worker.process_id().await.expect("running");

    let killed = std::process::Command::new("kill")
        .args(["-9", &first.to_string()])
        .status()
        .expect("kill runs");

    assert!(killed.success());
    assert_eq!(fixes(&worker, CheckProfile::default()).await.len(), 1);
    assert_ne!(worker.process_id().await, Some(first));
}
