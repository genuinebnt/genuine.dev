//! What running tools said, kept in Postgres: written off the driver's path and read back in order.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_pack_switches.rs`.

mod support;

use std::time::Duration;

use agent_core::{CallId, Frame, RunId};
use agent_runtime::hub::FrameLog;
use genuine_dev::infra::agent::frame_log::{PgFrameLog, of_run};
use uuid::Uuid;

use support::fresh_database;

#[tokio::test]
async fn frames_a_tool_said_are_read_back_in_order_and_only_for_their_run() {
    let pool = fresh_database().await;
    let log = PgFrameLog::spawn(pool.clone());
    let (mine, other) = (RunId(Uuid::new_v4()), RunId(Uuid::new_v4()));
    let call = CallId::new("c1").expect("id");

    log.record(
        mine,
        &Frame::Progress {
            call: call.clone(),
            note: "reading posts".into(),
            done: Some(1),
            total: Some(4),
        },
    );
    log.record(
        other,
        &Frame::Heartbeat {
            call: call.clone(),
            note: None,
            done: None,
            total: None,
        },
    );
    log.record(
        mine,
        &Frame::Partial {
            call,
            content: serde_json::json!({ "found": 2 }),
        },
    );

    let mut kept = Vec::new();
    for _ in 0..50 {
        kept = of_run(&pool, mine).await.expect("read");
        if kept.len() == 2 {
            break;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    let kinds: Vec<&str> = kept.iter().map(|frame| frame.kind.as_str()).collect();
    assert_eq!(kinds, ["progress", "partial"]);
    assert_eq!(kept[0].frame["note"], "reading posts");
}
