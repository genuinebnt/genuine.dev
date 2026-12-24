//! The first reader of the events outbox (docs/AGENT-PLAN.md §62 C4): tells the owner, in the notification tray, when
//! the assistant is waiting for their yes, a run of theirs could not be finished or readers' questions keep failing, so they
//! need not keep the assistant open to find out.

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

/// The notification kind for readers' questions that fail one after another.
pub const READERS_KIND: &str = "agent_readers_failed";

/// One failed question may be bad luck; this many in a row, within a day, is something the owner should look at.
const READERS_FAILED_IN_A_ROW: i64 = 3;

const INBOX_HREF: &str = "/admin/assistant/inbox";
const ASSISTANT_HREF: &str = "/admin/assistant";
const LOG_HREF: &str = "/admin/analytics/ai?view=log&who=reader&went=badly";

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

    /// Whether readers' questions have failed [`READERS_FAILED_IN_A_ROW`] times since one was answered, and the owner has not
    /// been told since then.
    async fn readers_news(&self) -> Result<bool, AppError> {
        Ok(sqlx::query_scalar(
            "with answered as (
                 select coalesce(max(ended_at), '-infinity') as at
                 from agent_runs where audience = 'guest' and state = 'finished')
             select (select count(*) from agent_runs r where r.audience = 'guest' and r.state = 'failed'
                       and r.ended_at > greatest(a.at, now() - interval '1 day')) >= $1
                and not exists (select 1 from notifications n where n.kind = $2 and n.created_at > a.at)
             from answered a",
        )
        .bind(READERS_FAILED_IN_A_ROW)
        .bind(READERS_KIND)
        .fetch_one(&self.pool)
        .await?)
    }

    async fn tell(&self, notice: Notice) -> Result<(), AppError> {
        let repo = PgNotificationRepository::new(self.pool.clone());
        let Notice {
            kind,
            title,
            body,
            href,
        } = notice;
        insert_notification(&repo, &self.hub, kind, title, body, Some(href), None).await?;
        Ok(())
    }
}

struct Notice {
    kind: &'static str,
    title: &'static str,
    body: &'static str,
    href: &'static str,
}

/// A guest's run is not the owner's business by itself: its asks go to the owner's inbox only if it is an owner run.
fn is_owners_run(payload: &Value) -> bool {
    audience(payload) == Some("admin")
}

fn is_readers_run(payload: &Value) -> bool {
    audience(payload) == Some("guest")
}

fn audience(payload: &Value) -> Option<&str> {
    payload.get("audience").and_then(Value::as_str)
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
            if event.kind == RUN_FAILED
                && is_readers_run(&event.payload)
                && self.readers_news().await?
            {
                self.tell(Notice {
                    kind: READERS_KIND,
                    title: "Readers' questions keep failing",
                    body: "The last ones got no answer. The log says why.",
                    href: LOG_HREF,
                })
                .await?;
            }
            return Ok(());
        }
        if event.kind == RUN_FAILED {
            return self
                .tell(Notice {
                    kind: FAILED_KIND,
                    title: "The assistant couldn't finish a run",
                    body: "Open the assistant to see where it stopped, then ask again.",
                    href: ASSISTANT_HREF,
                })
                .await;
        }
        if self.already_waiting_unread().await? {
            return Ok(());
        }
        self.tell(Notice {
            kind: WAITING_KIND,
            title: "The assistant is waiting for your yes",
            body: "It has a change ready. Nothing happens until you allow it.",
            href: INBOX_HREF,
        })
        .await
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
