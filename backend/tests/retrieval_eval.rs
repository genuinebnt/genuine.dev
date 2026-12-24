//! How often the passage search finds the right page for a question **with embeddings off** (docs/AGENT-PLAN.md §9), on
//! the built-in sample articles, against the keyword search it sits beside.
//!
//! What this does not show: anything about matching by meaning (no embedding model runs here), or the owner's own
//! questions (none are recorded; these were written by the assistant that built the search, before it first ran them).
//!
//! `cargo test --test retrieval_eval -- --nocapture` prints every miss.

mod support;

use agent_ports::stores::PageScope;
use genuine_dev::app::ports::ContentRepository;
use genuine_dev::infra::ai::embeddings;
use genuine_dev::infra::page_index::PgPageIndex;
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::retrieval::{self, QueryEmbedder};
use genuine_dev::infra::seed;
use genuine_dev::infra::seed_demo;
use support::fresh_database;

const SSA: &str = "building-ssa-form-by-hand";
const REGISTERS: &str = "how-a-compiler-runs-out-of-registers";
const MVCC: &str = "postgres-mvcc-dead-tuples-and-vacuum";
const BTREE: &str = "how-a-b-tree-survives-a-crash";
const CACHE: &str = "cache-lines-and-false-sharing";
const TAIL: &str = "tail-latency-and-why-averages-mislead";
const EXECUTOR: &str = "an-async-executor-from-scratch";
const BORROW: &str = "what-the-borrow-checker-checks";
const TCP: &str = "tcp-congestion-control-from-slow-start-to-bbr";
const DNS: &str = "how-a-dns-lookup-really-works";
const PASSWORDS: &str = "storing-passwords-properly";
const TLS: &str = "what-a-tls-1-3-handshake-proves";

/// A question, the article that answers it, and the headings under which the answer is (any one of them).
const QUESTIONS: [(&str, &str, &[&str]); 26] = [
    (
        "Where do phi functions have to go?",
        SSA,
        &["Placing the phi", "Dominance frontiers"],
    ),
    (
        "What goes wrong if I just replace phis with copies?",
        SSA,
        &["lost copy", "Getting out of SSA", "The swap"],
    ),
    (
        "Why does my JIT allocate registers with linear scan?",
        REGISTERS,
        &["Linear scan", "real compilers"],
    ),
    (
        "Which variable should be spilled to memory?",
        REGISTERS,
        &["Spilling"],
    ),
    (
        "Why is my table growing when I only update rows?",
        MVCC,
        &["row version", "Dead tuples", "HOT"],
    ),
    (
        "What stops vacuum from removing dead rows?",
        MVCC,
        &[
            "xmin horizon",
            "Idle in transaction",
            "hold it",
            "Dead tuples",
        ],
    ),
    (
        "What happens if the power fails in the middle of writing a page?",
        BTREE,
        &["Torn pages", "half written", "full page", "doublewrite"],
    ),
    (
        "Does a successful write mean the data is on disk?",
        BTREE,
        &["fsync", "durable", "half written"],
    ),
    (
        "Why are my threads slow when each has its own counter?",
        CACHE,
        &["False sharing", "Measuring it", "surprised"],
    ),
    (
        "Is it better to keep fields in separate arrays?",
        CACHE,
        &["Struct of arrays"],
    ),
    (
        "Can I take the average of the p99 from each server?",
        TAIL,
        &["average percentiles", "histograms"],
    ),
    (
        "Why does a load test hide the slow requests?",
        TAIL,
        &["Coordinated omission"],
    ),
    (
        "Should I send a second request when the first is slow?",
        TAIL,
        &["Hedged", "hedging"],
    ),
    (
        "How does the runtime know when to poll a task again?",
        EXECUTOR,
        &["waker", "Sleeping until woken", "A future does nothing"],
    ),
    (
        "Why won't the compiler let me insert into a map after a failed get?",
        BORROW,
        &["get-or-insert", "case it gets wrong", "Working around"],
    ),
    (
        "How can I borrow two parts of one struct mutably?",
        BORROW,
        &["Borrow fields", "overlaps", "Split slices"],
    ),
    (
        "Why does my download start slowly and then speed up?",
        TCP,
        &["Slow start"],
    ),
    (
        "Why does a large router buffer make latency worse?",
        TCP,
        &["Bufferbloat"],
    ),
    (
        "I changed a record but visitors still get the old address",
        DNS,
        &["nothing happened", "TTLs", "caches"],
    ),
    (
        "How long is a name-not-found answer remembered?",
        DNS,
        &["Negative caching", "negative"],
    ),
    (
        "Which hashing settings should I pick for logins?",
        PASSWORDS,
        &["Choosing parameters", "Time per hash", "One hash"],
    ),
    (
        "How do I move old password hashes to a new algorithm?",
        PASSWORDS,
        &["Rehash", "migrating"],
    ),
    (
        "Can someone replay early data sent before the handshake finishes?",
        TLS,
        &["0-RTT", "Resumption"],
    ),
    (
        "If someone steals the server key later, can they read old traffic?",
        TLS,
        &["Forward secrecy"],
    ),
    (
        "Which write-ahead log position makes replaying safe?",
        BTREE,
        &["LSN", "write-ahead"],
    ),
    (
        "What does the checker mean by a loan still being live?",
        BORROW,
        &["Liveness", "loan"],
    ),
];

/// Nothing on the site answers these.
const OFF_TOPIC: [&str; 4] = [
    "How long should I proof sourdough bread?",
    "What is a good beginner telescope?",
    "Which visa do I need for Japan?",
    "How do I prune tomato plants?",
];

#[derive(Default)]
struct Score {
    first: usize,
    top_five: usize,
    reciprocal: f64,
}

impl Score {
    fn add(&mut self, place: Option<usize>) {
        if let Some(place) = place {
            self.first += usize::from(place == 0);
            self.top_five += usize::from(place < 5);
            self.reciprocal += 1.0 / (place as f64 + 1.0);
        }
    }

    fn line(&self, label: &str) -> String {
        let n = QUESTIONS.len();
        format!(
            "{label}: first {}/{n}, in the first five {}/{n}, mean reciprocal rank {:.2}",
            self.first,
            self.top_five,
            self.reciprocal / n as f64
        )
    }
}

#[tokio::test]
async fn with_embeddings_off_questions_still_find_their_article() {
    let pool = fresh_database().await;
    seed::seed_if_empty(&pool).await.expect("sample pages");
    seed_demo::seed_demo(&pool).await.expect("sample articles");
    let repo = PgContentRepository::new(pool.clone());
    let none: Option<&QueryEmbedder<embeddings::RigEmbeddingProvider>> = None;

    let (mut passages, mut keywords) = (Score::default(), Score::default());
    let (mut right_section, mut section_of) = (0, 0);
    for (question, slug, headings) in QUESTIONS {
        let found = retrieval::passages(
            &PgPageIndex::new(pool.clone()),
            question,
            PageScope::PublishedOnly,
            5,
            none,
        )
        .await
        .expect("search");
        let place = found.passages.iter().position(|p| p.slug == slug);
        passages.add(place);
        keywords.add(
            repo.search_published(question)
                .await
                .expect("keyword search")
                .iter()
                .position(|d| d.slug == slug),
        );
        match place {
            Some(place) => {
                section_of += 1;
                let section = found.passages[place].section.clone().unwrap_or_default();
                let held = headings
                    .iter()
                    .any(|h| section.to_lowercase().contains(&h.to_lowercase()));
                right_section += usize::from(held);
                if !held {
                    println!("other section for \"{question}\": {section:?}");
                }
            }
            None => println!(
                "missed \"{question}\": {:?}",
                found.passages.iter().map(|p| &p.slug).collect::<Vec<_>>()
            ),
        }
    }
    println!("{}", passages.line("site.passages, words only"));
    println!("{}", keywords.line("site.search (every word)"));
    println!(
        "passage from an expected section: {right_section}/{section_of} of the articles found"
    );

    let mut answered = 0;
    for question in OFF_TOPIC {
        let found = retrieval::passages(
            &PgPageIndex::new(pool.clone()),
            question,
            PageScope::PublishedOnly,
            5,
            none,
        )
        .await
        .expect("search");
        answered += usize::from(!found.passages.is_empty());
    }
    println!(
        "off-topic questions that still got passages: {answered}/{}",
        OFF_TOPIC.len()
    );

    // Floors under the numbers in docs/perf/retrieval-b4.md, so a change that makes the fallback worse fails.
    assert!(passages.top_five >= FLOOR_TOP_FIVE, "{}", passages.top_five);
    assert!(passages.first >= FLOOR_FIRST, "{}", passages.first);
}

const FLOOR_TOP_FIVE: usize = 24;
const FLOOR_FIRST: usize = 22;
