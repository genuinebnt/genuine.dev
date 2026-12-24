//! B4 (docs/AGENT-PLAN.md §8.6): the meaning search through the HNSW index against an exact scan, and the whole hybrid
//! search, on synthetic chunks. Run by hand; the last numbers are in docs/perf/retrieval-b4.md.
//!
//! ```text
//! cargo test --test retrieval_bench -- --ignored --nocapture      # 1,000 and 10,000 chunks
//! BENCH_CHUNKS=100000 cargo test --test retrieval_bench -- --ignored --nocapture
//! ```
//!
//! The vectors are random points around topic centres, not real embeddings: latency and the effect of filtering carry
//! over, the recall of the index on real text does not.

mod support;

use std::time::Instant;

use pgvector::Vector;
use sqlx::{ConnectOptions, Connection, PgConnection, PgPool};
use uuid::Uuid;

use agent_ports::stores::PageScope;
use genuine_dev::app::ports::{Embedded, EmbeddingProvider};
use genuine_dev::error::AppError;
use genuine_dev::infra::page_index::PgPageIndex;
use genuine_dev::infra::retrieval::{self, QueryEmbedder};
use support::fresh_database;

const DIMS: usize = 1024;
const TOPICS: usize = 64;
const CHUNKS_PER_PAGE: usize = 10;
/// Topics whose pages are all drafts: what a reader asks about while the owner is still writing it.
const PRIVATE_TOPICS: usize = 4;
const QUERIES: usize = 50;
const TOP: usize = 40;
const MODEL: &str = "synthetic";

/// A small deterministic generator, so every run measures the same data.
struct Random(u64);

impl Random {
    fn next(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % 20_000) as f32 / 10_000.0 - 1.0
    }

    fn near(&mut self, centre: &[f32], spread: f32) -> Vec<f32> {
        centre.iter().map(|c| c + self.next() * spread).collect()
    }
}

struct Fixed(Vec<f32>);

impl EmbeddingProvider for Fixed {
    async fn embed(&self, _texts: Vec<String>) -> Result<Embedded, AppError> {
        Ok(Embedded {
            vectors: vec![self.0.clone()],
            usage: Default::default(),
        })
    }
}

async fn load(pool: &PgPool, chunks: usize, centres: &[Vec<f32>], random: &mut Random) {
    sqlx::query("drop index document_embeddings_embedding_idx")
        .execute(pool)
        .await
        .expect("drop index");
    let pages = chunks / CHUNKS_PER_PAGE;
    for page in 0..pages {
        let topic = page % TOPICS;
        // One page in five is a draft, and every page of the private topics.
        let status = if topic < PRIVATE_TOPICS || page % 5 == 0 {
            "draft"
        } else {
            "published"
        };
        let id = Uuid::now_v7();
        let text = format!("topic{topic} notes page{page}");
        sqlx::query(
            "insert into documents (id, slug, kind, title, body_markdown, body_html, search_text, status, published_at)
             values ($1, $2, 'post', $2, $3, $4, $3, $5, case when $5 = 'published' then now() end)",
        )
        .bind(id)
        .bind(format!("page-{page}"))
        .bind(&text)
        .bind(format!("<p>{text}</p>"))
        .bind(status)
        .execute(pool)
        .await
        .expect("page");
        let vectors: Vec<Vector> = (0..CHUNKS_PER_PAGE)
            .map(|_| Vector::from(random.near(&centres[topic], 0.8)))
            .collect();
        sqlx::query(
            "insert into document_embeddings (id, document_id, chunk_index, chunk_text, embedding, model)
             select gen_random_uuid(), $1, n - 1, $2, v, $4 from unnest($3::vector[]) with ordinality as u(v, n)",
        )
        .bind(id)
        .bind(&text)
        .bind(vectors)
        .bind(MODEL)
        .execute(pool)
        .await
        .expect("chunks");
    }
    let started = Instant::now();
    let mut connection = pool.acquire().await.expect("connection");
    sqlx::query("set maintenance_work_mem = '1GB'")
        .execute(&mut *connection)
        .await
        .expect("memory");
    sqlx::query(
        "create index document_embeddings_embedding_idx on document_embeddings using hnsw (embedding vector_cosine_ops)",
    )
    .execute(&mut *connection)
    .await
    .expect("index");
    sqlx::query("analyze").execute(pool).await.expect("analyze");
    println!("  HNSW index built in {:.1?}", started.elapsed());
}

/// The reader's query of `embeddings_repo::nearest_chunks`, ordered either way.
fn query(order: &str) -> String {
    format!(
        "select e.id from document_embeddings e join documents d on d.id = e.document_id \
         where e.model = $1 and ($4 or d.status = 'published') order by {order} limit $3"
    )
}

async fn run(connection: &mut PgConnection, sql: &str, vector: &[f32], every: bool) -> Vec<Uuid> {
    sqlx::query_scalar(sqlx::AssertSqlSafe(sql.to_owned()))
        .bind(MODEL)
        .bind(Vector::from(vector.to_vec()))
        .bind(TOP as i64)
        .bind(every)
        .fetch_all(connection)
        .await
        .expect("search")
}

fn percentile(times: &mut [f64], p: f64) -> f64 {
    times.sort_by(f64::total_cmp);
    times[((times.len() - 1) as f64 * p).round() as usize]
}

async fn compare(pool: &PgPool, label: &str, queries: &[Vec<f32>]) {
    let exact = query("(e.embedding <=> $2) + 0");
    let index = query("e.embedding <=> $2");
    let url = pool.connect_options().to_url_lossy();
    let mut plain = PgConnection::connect(url.as_str()).await.expect("connect");
    let mut forced = PgConnection::connect(url.as_str()).await.expect("connect");
    for setting in ["set enable_seqscan = off", "set enable_sort = off"] {
        sqlx::query(setting)
            .execute(&mut forced)
            .await
            .expect("setting");
    }
    let plan: Vec<String> = sqlx::query_scalar(sqlx::AssertSqlSafe(format!(
        "explain {}",
        index
            .replace("$1", &format!("'{MODEL}'"))
            .replace("$2", &format!("'{:?}'::vector", queries[0]))
            .replace("$3", &TOP.to_string())
            .replace("$4", "false")
    )))
    .fetch_all(&mut plain)
    .await
    .expect("plan");
    let planner_uses_index = plan.iter().any(|line| line.contains("embedding_idx"));

    let (mut exact_ms, mut index_ms) = (Vec::new(), Vec::new());
    let (mut returned, mut found, mut wanted) = (0, 0, 0);
    let mut fewest = usize::MAX;
    for vector in queries {
        let started = Instant::now();
        let truth = run(&mut plain, &exact, vector, false).await;
        exact_ms.push(started.elapsed().as_secs_f64() * 1000.0);
        let started = Instant::now();
        let got = run(&mut forced, &index, vector, false).await;
        index_ms.push(started.elapsed().as_secs_f64() * 1000.0);
        returned += got.len();
        fewest = fewest.min(got.len());
        found += truth.iter().filter(|id| got.contains(id)).count();
        wanted += truth.len();
    }
    println!(
        "  {label}: exact p50 {:.1} ms p95 {:.1} ms | index p50 {:.1} ms p95 {:.1} ms, recall@{TOP} {:.2}, \
         rows {:.1} of {TOP} (fewest {fewest}) | planner picks the index by itself: {planner_uses_index}",
        percentile(&mut exact_ms, 0.5),
        percentile(&mut exact_ms, 0.95),
        percentile(&mut index_ms, 0.5),
        percentile(&mut index_ms, 0.95),
        found as f64 / wanted.max(1) as f64,
        returned as f64 / queries.len() as f64,
    );
}

#[tokio::test(flavor = "multi_thread")]
#[ignore = "a benchmark, run by hand"]
async fn b4_retrieval() {
    let sizes: Vec<usize> = match std::env::var("BENCH_CHUNKS") {
        Ok(size) => vec![size.parse().expect("a number")],
        Err(_) => vec![1_000, 10_000],
    };
    for chunks in sizes {
        println!("{chunks} chunks");
        let pool = fresh_database().await;
        let mut random = Random(0x2545_f491_4f6c_dd1d);
        let centres: Vec<Vec<f32>> = (0..TOPICS)
            .map(|_| (0..DIMS).map(|_| random.next()).collect())
            .collect();
        load(&pool, chunks, &centres, &mut random).await;
        // A topic only has pages when there are at least that many pages.
        let topics = TOPICS.min(chunks / CHUNKS_PER_PAGE);

        let public: Vec<Vec<f32>> = (0..QUERIES)
            .map(|i| {
                let topic = PRIVATE_TOPICS + i % (topics - PRIVATE_TOPICS);
                random.near(&centres[topic], 0.8)
            })
            .collect();
        let private: Vec<Vec<f32>> = (0..QUERIES)
            .map(|i| random.near(&centres[i % PRIVATE_TOPICS], 0.8))
            .collect();
        compare(&pool, "reader, public topic ", &public).await;
        compare(&pool, "reader, private topic", &private).await;

        let mut hybrid = Vec::new();
        for (i, vector) in public.iter().enumerate() {
            let embedder = QueryEmbedder {
                provider: Fixed(vector.clone()),
                model: MODEL.to_owned(),
            };
            let question = format!(
                "notes on topic{}",
                PRIVATE_TOPICS + i % (topics - PRIVATE_TOPICS)
            );
            let started = Instant::now();
            retrieval::passages(
                &PgPageIndex::new(pool.clone()),
                &question,
                PageScope::PublishedOnly,
                5,
                Some(&embedder),
            )
            .await
            .expect("hybrid");
            hybrid.push(started.elapsed().as_secs_f64() * 1000.0);
        }
        println!(
            "  hybrid, end to end without the embedding call: p50 {:.1} ms p95 {:.1} ms",
            percentile(&mut hybrid, 0.5),
            percentile(&mut hybrid, 0.95)
        );
        drop_database(pool).await;
    }
}

/// The large corpora take gigabytes, so each goes as soon as it has been measured.
async fn drop_database(pool: PgPool) {
    let url = pool.connect_options().to_url_lossy();
    let name = url.path().trim_start_matches('/').to_owned();
    let mut server = url.clone();
    server.set_path("postgres");
    pool.close().await;
    let mut admin = PgConnection::connect(server.as_str())
        .await
        .expect("connect");
    sqlx::query(sqlx::AssertSqlSafe(format!(
        "drop database {name} with (force)"
    )))
    .execute(&mut admin)
    .await
    .expect("drop the benchmark database");
}
