//! Operations that reach outside the app (docs/AGENT-PLAN.md §60 batch 2, tier T3): `newsletter.send_test` mails a test
//! of a newsletter template to the owner's own address, `backup.run` writes the content backup to its repository and
//! `github.sync` sends the published posts to the GitHub mirror. Each is the app's own button, pressed by the owner's
//! Allow card. None can be taken back (a mail has been sent, a commit made), so the journal records them with a
//! plain sentence and Undo says why it is not offered.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::invalid;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{journal_change, send};

pub const SEND_TEST: &str = "newsletter.send_test";
pub const RUN_BACKUP: &str = "backup.run";
pub const SYNC_GITHUB: &str = "github.sync";

/// A backup copies every post and may wait for the repository; a mail waits for the mail server.
const TIMEOUT_MS: u32 = 90_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;
const TEMPLATES: [&str; 4] = ["new-post", "confirm", "welcome", "digest"];

pub fn owns(tool: &str) -> bool {
    matches!(tool, SEND_TEST | RUN_BACKUP | SYNC_GITHUB)
}

/// Why Undo is not offered: what each one did has already left the app.
pub fn reverse(tool: &str) -> Reversal {
    Reversal::Refused(
        match tool {
            SEND_TEST => "the test mail has already been sent",
            RUN_BACKUP => "the backup has already been written; an older one is kept beside it",
            _ => "the commit has already been made on GitHub; revert it there if it is wrong",
        }
        .to_owned(),
    )
}

#[derive(Clone, Copy, PartialEq)]
enum Which {
    Test,
    Backup,
    Sync,
}

impl Which {
    fn tool(self) -> &'static str {
        match self {
            Which::Test => SEND_TEST,
            Which::Backup => RUN_BACKUP,
            Which::Sync => SYNC_GITHUB,
        }
    }

    fn description(self) -> &'static str {
        match self {
            Which::Test => {
                "Proposes sending a test copy of a newsletter mail (new-post, confirm or digest) to the owner's own address; nobody else gets it."
            }
            Which::Backup => {
                "Proposes running the content backup now, which writes every post and setting to the backup repository."
            }
            Which::Sync => {
                "Proposes sending the published posts to the GitHub mirror now; it makes a commit only when something changed."
            }
        }
    }

    fn schema(self) -> Value {
        match self {
            Which::Test => json!({
                "type": "object",
                "properties": {
                    "template": { "type": "string", "enum": TEMPLATES, "description": "Which mail to send (default new-post)" }
                }
            }),
            _ => json!({ "type": "object", "properties": {} }),
        }
    }

    fn request(self, args: &Value) -> Result<Request, ToolError> {
        Ok(match self {
            Which::Test => {
                let template = template_of(args)?;
                Request {
                    verb: WriteVerb::Post,
                    uri: "/api/admin/newsletter/test".to_owned(),
                    body: Some(json!({ "template": template })),
                }
            }
            Which::Backup => Request {
                verb: WriteVerb::Post,
                uri: "/api/admin/backup/run".to_owned(),
                body: None,
            },
            Which::Sync => Request {
                verb: WriteVerb::Post,
                uri: "/api/admin/publish/sync".to_owned(),
                body: None,
            },
        })
    }

    /// What happened, in one sentence for the journal, from the route's answer.
    fn outcome(self, answer: &Value) -> String {
        match self {
            Which::Test => format!(
                "Sent a test mail to {}",
                answer
                    .get("sent_to")
                    .and_then(Value::as_str)
                    .unwrap_or("the owner")
            ),
            Which::Backup => {
                if answer.get("ok").and_then(Value::as_bool) == Some(false) {
                    "The backup ran but did not finish".to_owned()
                } else {
                    "Ran the content backup".to_owned()
                }
            }
            Which::Sync => {
                if answer.get("committed").and_then(Value::as_bool) == Some(true) {
                    format!(
                        "Sent {} files to the GitHub mirror",
                        answer
                            .get("files_changed")
                            .and_then(Value::as_u64)
                            .unwrap_or(0)
                    )
                } else {
                    "The GitHub mirror was already up to date".to_owned()
                }
            }
        }
    }
}

fn template_of(args: &Value) -> Result<&str, ToolError> {
    let template = args
        .get("template")
        .and_then(Value::as_str)
        .unwrap_or("new-post");
    if TEMPLATES.contains(&template) {
        Ok(template)
    } else {
        Err(invalid("`template` is new-post, confirm or digest"))
    }
}

struct Operate {
    which: Which,
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Operate {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            self.which.request(args)?;
            if self.which == Which::Test && crate::infra::mailer::test_recipient().is_none() {
                return Err(invalid(
                    "a test mail has nowhere to go: MAIL_FROM is not set on the server",
                ));
            }
            Ok(())
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let request = self.which.request(&args)?;
            let answer = send(
                &*self.dispatch,
                &context,
                request,
                "running it",
                "that page is missing",
            )
            .await?;
            let said = self.which.outcome(&answer);
            let entry = journal_change(
                &self.pool,
                &context,
                self.which.tool(),
                ("operation", self.which.tool()),
                &Value::Null,
                &json!({ "operation": { "said": said } }),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "done": true, "said": said, "journal": entry }),
            ))
        })
    }
}

/// The pack's tools, ready to register at tier T3.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    [Which::Test, Which::Backup, Which::Sync]
        .into_iter()
        .map(|which| {
            let tool: Arc<dyn Tool> = Arc::new(Operate {
                which,
                descriptor: ToolDescriptor {
                    name: ToolName::new(which.tool())?,
                    description: format!(
                        "{} The owner must allow it, and it cannot be taken back.",
                        which.description()
                    ),
                    input_schema: which.schema(),
                    effect: EffectClass::Propose,
                    site: Site::Server,
                    timeout_ms: TIMEOUT_MS,
                    output_cap_bytes: OUTPUT_CAP_BYTES,
                    idempotency: Idempotency::Keyed,
                    requires_owner: true,
                    owner_when_tainted: false,
                },
                dispatch: dispatch.clone(),
                pool: pool.clone(),
            });
            Ok(tool)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_unknown_template_is_refused_before_the_card() {
        let which = Which::Test;
        assert!(which.request(&json!({ "template": "spam" })).is_err());
        let request = which.request(&json!({})).expect("the default is new-post");
        assert_eq!(request.body, Some(json!({ "template": "new-post" })));
    }

    #[test]
    fn what_happened_is_said_from_the_routes_answer() {
        assert_eq!(
            Which::Sync.outcome(&json!({ "committed": false })),
            "The GitHub mirror was already up to date"
        );
        assert_eq!(
            Which::Sync.outcome(&json!({ "committed": true, "files_changed": 3 })),
            "Sent 3 files to the GitHub mirror"
        );
        assert_eq!(
            Which::Backup.outcome(&json!({ "ok": false })),
            "The backup ran but did not finish"
        );
    }

    #[test]
    fn undo_says_why_it_is_not_offered() {
        for tool in [SEND_TEST, RUN_BACKUP, SYNC_GITHUB] {
            assert!(owns(tool));
            assert!(matches!(reverse(tool), Reversal::Refused(_)));
        }
    }
}
