//! `docs.propose_replace_everywhere` (docs/redesign `AdminTools`, tier T1): the same words changed in every document that says
//! them, left in the owner's inbox as one suggestion per line. Nothing is changed by the tool; the owner accepts or discards
//! each one, and an accepted one goes the way of any `docs.propose_replace_text` suggestion (saved on a draft, waiting in the
//! editor on a live post).
//!
//! It finds the words the way Author tools → Find and replace does, so links, addresses, block names and code are left alone.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_pack::{AdminDispatch, fit};
use super::docs_pack::{failed, invalid};
use crate::domain::find_in_writing::{Search, parse_replacement, passages, replaced};

pub const TOOL_NAME: &str = "docs.propose_replace_everywhere";

const TIMEOUT_MS: u32 = 60_000;
const OUTPUT_CAP_BYTES: u32 = 4 * 1024;
/// The most suggestions one call leaves, so a common word cannot fill the owner's inbox.
const MAX_PROPOSALS: usize = 25;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Args {
    find: String,
    replacement: String,
    #[serde(default)]
    match_capitals: bool,
    #[serde(default = "on")]
    whole_words: bool,
    #[serde(default = "on")]
    drafts: bool,
    #[serde(default)]
    why: Option<String>,
}

fn on() -> bool {
    true
}

struct ProposeEverywhere {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl ProposeEverywhere {
    async fn post(
        &self,
        uri: &str,
        body: Value,
        run: &str,
        what: &str,
    ) -> Result<Result<Value, String>, ToolError> {
        let (status, answer) = self
            .dispatch
            .post(uri.to_owned(), body, run.to_owned())
            .await
            .map_err(failed)?;
        match status {
            200..=299 => Ok(Ok(answer)),
            400 | 404 | 409 | 422 => Ok(Err(fit(answer, 200).to_string())),
            _ => Err(failed(format!("{what} failed with status {status}"))),
        }
    }
}

impl Tool for ProposeEverywhere {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: Args =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let with =
                parse_replacement(&args.replacement).map_err(|error| invalid(error.to_string()))?;
            let search = Search {
                find: args.find,
                match_capitals: args.match_capitals,
                whole_words: args.whole_words,
                inside_code: false,
            }
            .parsed()
            .map_err(|error| invalid(error.to_string()))?;
            let run = context.run.0.to_string();
            let found = self
                .post(
                    "/api/admin/find-in-writing",
                    json!({
                        "find": search.find, "match_capitals": search.match_capitals, "whole_words": search.whole_words,
                        "drafts": args.drafts,
                    }),
                    &run,
                    "looking for the words",
                )
                .await?
                .map_err(invalid)?;

            let mut proposed = Vec::new();
            let mut left_out = Vec::new();
            let mut total = 0;
            let mut more = found.get("more").and_then(Value::as_bool).unwrap_or(false);
            'documents: for document in found["documents"].as_array().into_iter().flatten() {
                let slug = document["slug"].as_str().unwrap_or_default();
                if document["hits"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .any(|hit| hit["part"] != "text")
                {
                    left_out.push(json!({ "slug": slug, "why": "its title or summary says it too; change that with docs.set_metadata or tell the owner" }));
                }
                let (status, doc) = self
                    .dispatch
                    .get(format!("/api/admin/docs/{slug}"))
                    .await
                    .map_err(failed)?;
                let Some(body) = doc.get("body_markdown").and_then(Value::as_str) else {
                    left_out.push(
                        json!({ "slug": slug, "why": format!("it could not be read ({status})") }),
                    );
                    continue;
                };
                let mut hits = search.in_markdown(body);
                // A place that already reads like the replacement needs no suggestion.
                hits.retain(|hit| body[hit.clone()] != with);
                let mut kept = 0;
                for (lines, numbers) in passages(body, &hits) {
                    if total == MAX_PROPOSALS {
                        more = true;
                        if kept > 0 {
                            proposed.push(json!({ "slug": slug, "suggestions": kept }));
                        }
                        break 'documents;
                    }
                    let quote = &body[lines.clone()];
                    let inside: Vec<_> = numbers
                        .iter()
                        .map(|&number| {
                            hits[number].start - lines.start..hits[number].end - lines.start
                        })
                        .collect();
                    let every: Vec<usize> = (0..inside.len()).collect();
                    let answer = self
                        .post(
                            "/api/admin/agent/proposals",
                            json!({
                                "slug": slug, "quote": quote, "replacement": replaced(quote, &inside, &every, &with), "why": args.why,
                            }),
                            &run,
                            "keeping a suggestion",
                        )
                        .await?;
                    match answer {
                        Ok(_) => {
                            kept += 1;
                            total += 1;
                        }
                        Err(why) => left_out.push(json!({ "slug": slug, "why": why })),
                    }
                }
                if kept > 0 {
                    proposed.push(json!({ "slug": slug, "suggestions": kept }));
                }
            }
            Ok(ToolOutput::content(json!({
                "suggestions": total,
                "documents": proposed,
                "left_out": left_out,
                "more": more,
                "note": if total == 0 {
                    "nothing was left in the inbox"
                } else {
                    "kept in the owner's inbox, one per line; nothing was changed. Do not wait for an answer."
                },
            })))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(ProposeEverywhere {
        descriptor: ToolDescriptor {
            name: ToolName::new(TOOL_NAME)?,
            description: "Looks for the same words in the text of every post, wiki page and note, and leaves one suggestion per \
                          line that says them in the owner's inbox. Nothing is changed, no card is shown and you do not wait: the \
                          owner accepts or discards each one. Use it for a name or a spelling that should be the same \
                          everywhere. Code, links and block names are never touched; titles and summaries are only reported."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "find": { "type": "string", "description": "The words to look for, as they are written now" },
                    "replacement": { "type": "string", "description": "What to put in their place, one line" },
                    "match_capitals": { "type": "boolean", "description": "Whether capitals must match; off when left out" },
                    "whole_words": { "type": "boolean", "description": "Whether only whole words count; on when left out" },
                    "drafts": { "type": "boolean", "description": "Whether drafts are looked at too; on when left out" },
                    "why": { "type": "string", "description": "One line on why, for the owner" }
                },
                "required": ["find", "replacement"]
            }),
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: false,
            owner_when_tainted: false,
        },
        dispatch,
    })])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    use agent_core::{CallId, RunId};

    use crate::infra::agent::admin_pack::WriteVerb;

    /// Two documents that say "web socket", one of them in its title too, and an inbox.
    #[derive(Default)]
    struct Fake {
        inbox: Mutex<Vec<Value>>,
    }

    impl AdminDispatch for Fake {
        fn get(&self, uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
            Box::pin(async move {
                let body = if uri.ends_with("/logs") {
                    "A web socket, one web socket.\n\n`web socket`\n\nThe web socket closes."
                } else {
                    "Up to a [web socket](/web socket)."
                };
                Ok((200, json!({ "body_markdown": body })))
            })
        }

        fn write(
            &self,
            _verb: WriteVerb,
            uri: String,
            body: Option<Value>,
            _run: String,
        ) -> BoxFuture<'_, Result<(u16, Value), String>> {
            Box::pin(async move {
                if uri.ends_with("/find-in-writing") {
                    return Ok((
                        200,
                        json!({ "more": false, "documents": [
                            { "slug": "logs", "hits": [{ "part": "text" }] },
                            { "slug": "proxy", "hits": [{ "part": "title" }, { "part": "text" }] },
                        ] }),
                    ));
                }
                self.inbox
                    .lock()
                    .expect("inbox")
                    .push(body.unwrap_or_default());
                Ok((200, json!({ "id": "p" })))
            })
        }
    }

    #[tokio::test]
    async fn every_line_that_says_it_becomes_one_suggestion_and_a_title_is_only_reported() {
        let inbox = Arc::new(Fake::default());
        let tool = tools(inbox.clone()).expect("tools").remove(0);
        let context = ToolContext::detached(
            RunId(uuid::Uuid::nil()),
            CallId::new("c1").expect("id"),
            "k".into(),
        );

        let answer = tool
            .call(
                context,
                json!({ "find": "web socket", "replacement": "WebSocket" }),
            )
            .await
            .expect("suggested");

        let left: Vec<(String, String)> = inbox
            .inbox
            .lock()
            .expect("inbox")
            .iter()
            .map(|one| {
                let text = |key: &str| one[key].as_str().unwrap_or_default().to_owned();
                (text("quote"), text("replacement"))
            })
            .collect();
        assert_eq!(
            left,
            [
                (
                    "A web socket, one web socket.".to_owned(),
                    "A WebSocket, one WebSocket.".to_owned()
                ),
                (
                    "The web socket closes.".to_owned(),
                    "The WebSocket closes.".to_owned()
                ),
                (
                    "Up to a [web socket](/web socket).".to_owned(),
                    "Up to a [WebSocket](/web socket).".to_owned()
                ),
            ]
        );
        assert_eq!(answer.content["suggestions"], 3);
        assert_eq!(answer.content["left_out"][0]["slug"], "proxy");
    }
}
