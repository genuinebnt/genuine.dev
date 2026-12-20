//! The first reader of the events outbox (docs/AGENT-PLAN.md §62 C4): tells the owner, in the notification tray, when
//! the assistant is waiting for their yes or a run of theirs could not be finished, so they need not keep the assistant
//! open to find out.

use serde_json::Value;
use sqlx::PgPool;

use crate::error::AppError;
use crate::infra::agent::run_index::{RUN_FAILED, RUN_NEEDS_OWNER};
use crate::infra::events::{Consumer, Event};
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};

/// The notification kind for "changes are waiting for you". The owner routes it with the assistant and jobs event.
pub const WAITING_KIND: &str = "agent_waiting";
/// The notification kind for a run that could not be finished. The `_failed` ending gives it the warning look.
pub const FAILED_KIND: &str = "agent_run_failed";

const INBOX_HREF: &str = "/admin/assistant/inbox";
const ASSISTANT_HREF: &str = "/admin/assistant";

/// Turns run events into tray notifications.
pub struct RunNotices {
    pool: PgPool,
    hub: NotificationHub,
}

impl RunNotices {
    pub fn new(pool: PgPool, hub: NotificationHub) -> Self {
        Self { pool, hub }
    }

    /// One tray item is enough while the owner has not read it: the inbox lists every change that waits, so a second
    /// item would only repeat it.
    async fn already_waiting_unread(&self) -> Result<bool, AppError> {
        Ok(sqlx::query_scalar(
            "select exists (select 1 from notifications where kind = $1 and read_at is null)",
        )
        .bind(WAITING_KIND)
        .fetch_one(&self.pool)
        .await?)
    }
}

/// A guest's run is not the owner's business: its asks go to the owner's inbox only if it is an owner run.
fn is_owners_run(payload: &Value) -> bool {
    payload.get("audience").and_then(Value::as_str) == Some("admin")
}

impl Consumer for RunNotices {
    fn name(&self) -> &'static str {
        "agent.run_notices"
    }

    fn wants(&self, kind: &str) -> bool {
        kind == RUN_NEEDS_OWNER || kind == RUN_FAILED
    }

    async fn handle(&self, event: &Event) -> Result<(), AppError> {
        if !is_owners_run(&event.payload) {
            return Ok(());
        }
        let notice = if event.kind == RUN_NEEDS_OWNER {
            if self.already_waiting_unread().await? {
                return Ok(());
            }
            (
                WAITING_KIND,
                "The assistant is waiting for your yes",
                "It has a change ready. Nothing happens until you allow it.",
                INBOX_HREF,
            )
        } else {
            (
                FAILED_KIND,
                "The assistant couldn't finish a run",
                "Open the assistant to see where it stopped, then ask again.",
                ASSISTANT_HREF,
            )
        };
        let (kind, title, body, href) = notice;
        insert_notification(
            &PgNotificationRepository::new(self.pool.clone()),
            &self.hub,
            kind,
            title,
            body,
            Some(href),
            None,
        )
        .await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_guests_run_never_reaches_the_owners_tray() {
        assert!(is_owners_run(&json!({ "audience": "admin" })));
        assert!(!is_owners_run(&json!({ "audience": "guest" })));
        assert!(!is_owners_run(&json!({})));
    }
}
