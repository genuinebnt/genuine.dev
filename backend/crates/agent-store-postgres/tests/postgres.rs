//! The adapter against a real Postgres. Uses `TEST_DATABASE_SERVER_URL` (a server URL with no database path)
//! when set, otherwise starts one container for the whole file, like the host's own integration tests.

// An integration test file is not `cfg(test)` to clippy, so its helpers need the allowance the test functions get.
#![allow(clippy::expect_used)]

use std::sync::Arc;

use agent_core::{
    CallId, Config, DetectorConfig, EffectClass, Message, Policy, Role, RoleId, RolePolicy, RunId,
    RunState, Site, ToolCall, ToolName, Usage,
};
use agent_ports::stores::{
    Added, Changed, MemoryChange, MemoryFilter, MemoryId, MemoryState, MemoryStore, NewMemory,
    StoreFailed,
};
use agent_ports::{ModelResponse, RunStore, StepRecord, StoreError, Tool, ToolOutput};
use agent_runtime::{Runtime, Tools};
use agent_store_postgres::{
    CONVERSATIONS_MIGRATION_SQL, GroupedRunStore, LEDGER_MIGRATION_SQL, MEMORIES_MIGRATION_SQL,
    MIGRATION_SQL, PROPOSALS_MIGRATION_SQL, PgConversations, PgLedger, PgMemories, PgProposals,
    PgRunStore, REPLIES_MIGRATION_SQL, RecordWriter,
};
use agent_testkit::{
    FakeClock, FnTool, RecordingSink, ScriptedAdmission, ScriptedInbox, ScriptedModel, conformance,
    descriptor,
};
use sqlx::{Connection, PgConnection, PgPool};
use uuid::Uuid;

/// The server tests connect through, and the database with the agent tables every test database is cloned from.
struct SharedServer {
    /// Server URL with no database path.
    url: String,
    template: String,
    // Held only to keep the container (and the runtime its client lives on) alive for the whole test
    // binary; the testcontainers reaper removes it on exit. The container is absent when the
    // environment provides the server.
    _container: Option<testcontainers::ContainerAsync<testcontainers::GenericImage>>,
    _runtime: tokio::runtime::Runtime,
}

fn shared_server() -> &'static SharedServer {
    static SHARED: std::sync::OnceLock<SharedServer> = std::sync::OnceLock::new();
    SHARED.get_or_init(|| {
        // Each `#[tokio::test]` has its own runtime, and blocking inside one is not allowed, so the
        // one-time setup gets a thread and a runtime of its own.
        std::thread::spawn(|| {
            let runtime = tokio::runtime::Runtime::new().expect("test setup runtime");
            let (container, url) = runtime.block_on(start_server());
            let template = format!("agent_template_{}", Uuid::now_v7().simple());
            runtime.block_on(migrate_template(&url, &template));
            SharedServer {
                url,
                template,
                _container: container,
                _runtime: runtime,
            }
        })
        .join()
        .expect("shared Postgres setup")
    })
}

async fn start_server() -> (
    Option<testcontainers::ContainerAsync<testcontainers::GenericImage>>,
    String,
) {
    if let Ok(url) = std::env::var("TEST_DATABASE_SERVER_URL") {
        return (None, url);
    }
    use testcontainers::core::wait::LogWaitStrategy;
    use testcontainers::core::{IntoContainerPort, WaitFor};
    use testcontainers::runners::AsyncRunner;
    use testcontainers::{GenericImage, ImageExt};
    let container = GenericImage::new("pgvector/pgvector", "pg17")
        .with_wait_for(WaitFor::Log(
            LogWaitStrategy::stdout_or_stderr("database system is ready to accept connections")
                .with_times(2),
        ))
        .with_exposed_port(5432.tcp())
        .with_env_var("POSTGRES_USER", "postgres")
        .with_env_var("POSTGRES_PASSWORD", "postgres")
        .start()
        .await
        .expect("start a Postgres container — is Docker running?");
    let port = container.get_host_port_ipv4(5432).await.expect("port");
    (
        Some(container),
        format!("postgres://postgres:postgres@127.0.0.1:{port}"),
    )
}

async fn migrate_template(server_url: &str, template: &str) {
    let mut admin = PgConnection::connect(&format!("{server_url}/postgres"))
        .await
        .expect("connect to the test server");
    sqlx::query(sqlx::AssertSqlSafe(format!("create database {template}")))
        .execute(&mut admin)
        .await
        .expect("create the template database");
    let pool = PgPool::connect(&format!("{server_url}/{template}"))
        .await
        .expect("connect to the template database");
    for sql in [
        MIGRATION_SQL,
        LEDGER_MIGRATION_SQL,
        PROPOSALS_MIGRATION_SQL,
        CONVERSATIONS_MIGRATION_SQL,
        MEMORIES_MIGRATION_SQL,
        REPLIES_MIGRATION_SQL,
    ] {
        sqlx::raw_sql(sql)
            .execute(&pool)
            .await
            .expect("apply a migration");
    }
    // A template can't be cloned while anything is connected to it.
    pool.close().await;
}

/// A database of its own with the agent tables, cloned from the shared template.
async fn fresh_pool() -> PgPool {
    let server = shared_server();
    let name = format!("agent_test_{}", Uuid::now_v7().simple());
    let mut admin = PgConnection::connect(&format!("{}/postgres", server.url))
        .await
        .expect("connect to the test server");
    sqlx::query(sqlx::AssertSqlSafe(format!(
        "create database {name} template {}",
        server.template
    )))
    .execute(&mut admin)
    .await
    .expect("clone the template database");
    PgPool::connect(&format!("{}/{name}", server.url))
        .await
        .expect("connect to the test database")
}

async fn fresh_store() -> PgRunStore {
    PgRunStore::new(fresh_pool().await)
}

#[tokio::test]
async fn the_postgres_ledger_passes_the_ledger_conformance_suite() {
    let pool = fresh_pool().await;
    conformance::ledger_conformance(&PgLedger::new(pool)).await;
}

#[tokio::test]
async fn conversations_in_postgres_pass_the_conformance_suite() {
    let store = PgConversations::new(fresh_pool().await);
    conformance::conversation_store_conformance(&store).await;
    conformance::turn_search_conformance(&store, &store, 1024).await;
}

#[tokio::test]
async fn memories_in_postgres_pass_the_conformance_suite() {
    let store = PgMemories::new(fresh_pool().await);
    conformance::memory_store_conformance(&store).await;
    conformance::memory_search_conformance(&store, &store, 1024).await;
}

/// Keeps records in a table of its own, and refuses the one that says no.
struct Records;

impl RecordWriter for Records {
    fn write<'a>(
        &'a self,
        change: &'a mut PgConnection,
        record: serde_json::Value,
    ) -> agent_ports::BoxFuture<'a, Result<Option<String>, StoreFailed>> {
        Box::pin(async move {
            sqlx::query("insert into records values ($1)")
                .bind(&record)
                .execute(change)
                .await
                .expect("the record is written");
            Ok((record == "no").then(|| "it said no".to_owned()))
        })
    }
}

#[tokio::test]
async fn a_change_to_a_memory_stands_only_with_its_record() {
    let pool = fresh_pool().await;
    sqlx::query("create table records (said jsonb)")
        .execute(&pool)
        .await
        .expect("table");
    let store = PgMemories::with_records(pool.clone(), Arc::new(Records));
    let note = |text: &str| NewMemory {
        id: MemoryId(Uuid::now_v7()),
        text: text.to_owned(),
        about: None,
        state: MemoryState::Approved,
        always: false,
        learned_in: None,
        origin: None,
    };
    let refused = store.add(note("Refused"), Some("no".into())).await;
    assert_eq!(refused, Ok(Added::RecordRefused("it said no".to_owned())));
    let kept = note("Kept");
    let id = kept.id;
    assert_eq!(store.add(kept, Some("yes".into())).await, Ok(Added::New));
    let reworded = MemoryChange {
        text: Some("Reworded".to_owned()),
        ..MemoryChange::default()
    };
    let refused = store.change(id, reworded, Some("no".into())).await;
    assert_eq!(refused, Ok(Changed::RecordRefused("it said no".to_owned())));

    let left = store.list(&MemoryFilter::default()).await.expect("read");
    let texts: Vec<&str> = left.iter().map(|note| note.text.as_str()).collect();
    assert_eq!(texts, ["Kept"]);
    let records: i64 = sqlx::query_scalar("select count(*) from records")
        .fetch_one(&pool)
        .await
        .expect("count");
    assert_eq!(records, 1);
    let without = PgMemories::new(pool);
    let lost = without.add(note("Lost"), Some("yes".into())).await;
    assert!(lost.is_err(), "a record is never dropped quietly");
}

#[tokio::test]
async fn proposals_in_postgres_pass_the_conformance_suite() {
    let store = PgProposals::new(fresh_pool().await);
    conformance::proposal_store_conformance(&store).await;
}

#[tokio::test]
async fn two_processes_racing_for_one_key_get_one_fresh_and_one_in_doubt() {
    use agent_ports::{Claim, Ledger};
    let pool = fresh_pool().await;
    let a = PgLedger::new(pool.clone());
    let b = PgLedger::new(pool);
    let (first, second) = tokio::join!(a.claim("race:1"), b.claim("race:1"));
    let outcomes = [first, second];
    assert_eq!(
        outcomes.iter().filter(|o| **o == Ok(Claim::Fresh)).count(),
        1,
        "{outcomes:?}"
    );
    assert_eq!(
        outcomes
            .iter()
            .filter(|o| **o == Ok(Claim::InDoubt))
            .count(),
        1,
        "{outcomes:?}"
    );
}

#[tokio::test]
async fn the_postgres_store_passes_the_run_store_conformance_suite() {
    let store = fresh_store().await;
    conformance::run_store_conformance(&store).await;
}

#[tokio::test]
async fn two_writers_racing_for_one_sequence_number_get_one_success_and_one_duplicate() {
    let store = fresh_store().await;
    let run = RunId(Uuid::now_v7());
    let record = || StepRecord {
        seq: 0,
        at_ms: 1,
        kind: "start".into(),
        payload: serde_json::json!({}),
    };
    let (a, b) = tokio::join!(store.append(run, record()), store.append(run, record()));
    let outcomes = [a, b];
    assert_eq!(
        outcomes.iter().filter(|o| o.is_ok()).count(),
        1,
        "{outcomes:?}"
    );
    assert!(
        outcomes.contains(&Err(StoreError::DuplicateSeq { run, seq: 0 })),
        "{outcomes:?}"
    );
}

#[tokio::test]
async fn a_run_driven_through_postgres_can_be_resumed_by_a_new_process() {
    let store = fresh_store().await;
    let store = Arc::new(store);
    let read: Arc<dyn Tool> = Arc::new(FnTool::new(
        descriptor("read_item", EffectClass::Read, Site::Server),
        |_| Ok(ToolOutput::content(serde_json::json!({"ok": true}))),
    ));
    let tools = Tools::new(vec![read], &[]).expect("tools");
    let role = RoleId::new("helper").expect("role");
    let config = Config {
        role: role.clone(),
        limits: agent_core::Limits::default(),
        policy: Policy::new().with_role(
            role,
            RolePolicy {
                allowed_tools: [ToolName::new("read_item").expect("name")].into(),
                allowed_effects: [EffectClass::Read].into(),
            },
        ),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let call = ToolCall {
        id: CallId::new("c1").expect("id"),
        tool: ToolName::new("read_item").expect("name"),
        args: serde_json::json!({}),
    };
    let answer = |text: &str, calls| {
        Ok(ModelResponse {
            text: text.into(),
            calls,
            usage: Usage::default(),
        })
    };
    let run = RunId(Uuid::now_v7());
    let first = Runtime {
        model: ScriptedModel::new([answer("", vec![call]), answer("done", vec![])]),
        store: store.clone(),
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools,
    };
    let finished = first
        .start(
            run,
            vec![Message::text(Role::User, "go")],
            &config,
            &mut ScriptedInbox::then_silent([]),
            &mut RecordingSink::default(),
        )
        .await
        .expect("drives");
    assert_eq!(finished.run.state, RunState::Done);

    // A new runtime with nothing in memory reads the run back from the database.
    let second_tools = Tools::new(vec![], &[]).expect("tools");
    let second = Runtime {
        model: ScriptedModel::new([]),
        store,
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools: second_tools,
    };
    let resumed = second
        .resume(
            run,
            &config,
            &mut ScriptedInbox::then_silent([]),
            &mut RecordingSink::default(),
        )
        .await
        .expect("resumes");
    assert_eq!(resumed.run, finished.run);
    assert_eq!(resumed.messages, finished.messages);
}

fn step_of(seq: u64) -> StepRecord {
    StepRecord {
        seq,
        at_ms: seq,
        kind: "start".into(),
        payload: serde_json::json!({ "seq": seq }),
    }
}

async fn seqs(store: &impl RunStore, run: RunId) -> Vec<u64> {
    let kept = store.load(run).await.expect("loads");
    kept.into_iter().map(|record| record.seq).collect()
}

#[tokio::test]
async fn the_grouped_store_passes_the_run_store_conformance_suite() {
    let store = GroupedRunStore::start(fresh_pool().await);
    conformance::run_store_conformance(&store).await;
}

#[tokio::test]
async fn runs_that_write_together_each_keep_their_own_order_in_a_few_transactions() {
    let pool = fresh_pool().await;
    let store = GroupedRunStore::start(pool.clone());
    let runs: Vec<RunId> = (0..8).map(|_| RunId(Uuid::now_v7())).collect();
    let mut receipts = Vec::new();
    for seq in 0..20 {
        for run in &runs {
            receipts.push(store.submit(*run, step_of(seq)).await);
        }
    }
    for receipt in receipts {
        assert_eq!(receipt.kept().await, Ok(()));
    }
    for run in runs {
        assert_eq!(seqs(&store, run).await, (0..20).collect::<Vec<_>>());
    }
    let transactions: i64 =
        sqlx::query_scalar("select count(distinct xmin::text) from agent_run_steps")
            .fetch_one(&pool)
            .await
            .expect("counts");
    assert!(
        transactions < 40,
        "160 records took {transactions} transactions"
    );
}

#[tokio::test]
async fn a_record_that_is_refused_does_not_take_the_other_runs_records_with_it() {
    let store = GroupedRunStore::start(fresh_pool().await);
    let (good, bad) = (RunId(Uuid::now_v7()), RunId(Uuid::now_v7()));
    let mut receipts = Vec::new();
    // The first keeps the writer busy, so the rest are one group.
    for (run, seq) in [(good, 0), (bad, 0), (good, 1), (bad, 2), (good, 2)] {
        receipts.push(store.submit(run, step_of(seq)).await);
    }
    let mut answers = Vec::new();
    for receipt in receipts {
        answers.push(receipt.kept().await);
    }
    assert_eq!(
        answers,
        [
            Ok(()),
            Ok(()),
            Ok(()),
            Err(StoreError::Gap {
                run: bad,
                expected: 1,
                got: 2
            }),
            Ok(()),
        ]
    );
    assert_eq!(seqs(&store, good).await, [0, 1, 2]);
    assert_eq!(seqs(&store, bad).await, [0]);
}

#[tokio::test]
async fn what_was_handed_over_is_kept_when_the_last_clone_is_dropped() {
    let pool = fresh_pool().await;
    let store = GroupedRunStore::start(pool.clone());
    let run = RunId(Uuid::now_v7());
    let mut receipts = Vec::new();
    for seq in 0..5 {
        receipts.push(store.submit(run, step_of(seq)).await);
    }
    drop(store);
    for receipt in receipts {
        assert_eq!(receipt.kept().await, Ok(()));
    }
    assert_eq!(seqs(&PgRunStore::new(pool), run).await, [0, 1, 2, 3, 4]);
}
