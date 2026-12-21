//! The writing-checker tools (docs/AGENT-PLAN.md §60 batch 2, tier T2): `grammar.add_word` and `grammar.remove_word` keep the
//! owner's dictionary, `grammar.set_rule` switches one of the checker's rules on or off. Each needs the owner's yes on the
//! Allow card and is journaled as the state of that one word or rule before and after, so Undo puts it back.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{asks_words, journal_change, send, within_daily_limit};
use crate::infra::grammar::HarperChecker;
use crate::infra::grammar_settings::PgGrammarSettings;

pub const ADD_WORD: &str = "grammar.add_word";
pub const REMOVE_WORD: &str = "grammar.remove_word";
pub const SET_RULE: &str = "grammar.set_rule";
pub const CHECK: &str = "grammar.check";

const SIDE: &str = "grammar";
const SETTINGS_URI: &str = "/api/admin/grammar/settings";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// Whether `tool` is one of this pack's, which is how Undo finds it.
pub fn owns(tool: &str) -> bool {
    matches!(tool, ADD_WORD | REMOVE_WORD | SET_RULE)
}

/// One thing the checker keeps a switch for, and the state the owner wants it in.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Item {
    Word(String),
    Rule(String),
}

impl Item {
    fn name(&self) -> &str {
        match self {
            Item::Word(name) | Item::Rule(name) => name,
        }
    }

    /// How the journal keeps one side: `{"word": …, "on": …}` or `{"rule": …, "on": …}`.
    fn side(&self, on: bool) -> Value {
        match self {
            Item::Word(word) => json!({ SIDE: { "word": word, "on": on } }),
            Item::Rule(rule) => json!({ SIDE: { "rule": rule, "on": on } }),
        }
    }

    fn from_side(side: &Value) -> Option<(Item, bool)> {
        let entry = side.get(SIDE)?;
        let on = entry.get("on")?.as_bool()?;
        match (entry.get("word"), entry.get("rule")) {
            (Some(word), _) => Some((Item::Word(word.as_str()?.to_owned()), on)),
            (_, Some(rule)) => Some((Item::Rule(rule.as_str()?.to_owned()), on)),
            _ => None,
        }
    }
}

/// A word goes into an address, so it is written out the way a path segment must be.
fn path_segment(word: &str) -> String {
    url::form_urlencoded::byte_serialize(word.as_bytes()).collect()
}

/// Whether the word is in the dictionary, or the rule is on, right now.
async fn state(dispatch: &dyn AdminDispatch, item: &Item) -> Result<bool, ToolError> {
    let (status, body) = dispatch
        .get(SETTINGS_URI.to_owned())
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the checker's settings failed with status {status}"
        )));
    }
    match item {
        Item::Word(word) => Ok(body
            .get("words")
            .and_then(Value::as_array)
            .is_some_and(|words| words.iter().any(|known| known.as_str() == Some(word)))),
        Item::Rule(rule) => body
            .get("rules")
            .and_then(Value::as_array)
            .and_then(|rules| {
                rules
                    .iter()
                    .find(|known| known.get("name").and_then(Value::as_str) == Some(rule))
            })
            .and_then(|known| known.get("enabled").and_then(Value::as_bool))
            .ok_or_else(|| invalid(format!("the checker has no rule `{rule}`"))),
    }
}

/// The request that puts `item` in the wanted state.
fn request(item: &Item, on: bool) -> Request {
    match (item, on) {
        (Item::Word(word), true) => Request {
            verb: WriteVerb::Post,
            uri: "/api/admin/grammar/words".to_owned(),
            body: Some(json!({ "word": word })),
        },
        (Item::Word(word), false) => Request {
            verb: WriteVerb::Delete,
            uri: format!("/api/admin/grammar/words/{}", path_segment(word)),
            body: None,
        },
        (Item::Rule(rule), _) => Request {
            verb: WriteVerb::Put,
            uri: format!("/api/admin/grammar/rules/{}", path_segment(rule)),
            body: Some(json!({ "enabled": on })),
        },
    }
}

/// Puts the word or rule back as it was.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let (Some((item, then)), Some((_, now))) = (
        Item::from_side(&entry.before),
        Item::from_side(&entry.after),
    ) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let found = state(dispatch, &item).await?;
    if found == then {
        return Ok(Reversal::Reversed { target: None });
    }
    debug_assert_eq!(found, now);
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let put_back = request(&item, then);
    let (status, _) = dispatch
        .write(put_back.verb, put_back.uri, put_back.body, run)
        .await
        .map_err(failed)?;
    Ok(if (200..300).contains(&status) {
        Reversal::Reversed { target: None }
    } else {
        Reversal::Refused(format!(
            "`{}` could not be put back ({status}). Nothing was changed",
            item.name()
        ))
    })
}

#[derive(Deserialize)]
struct WordArgs {
    word: String,
}

#[derive(Deserialize)]
struct RuleArgs {
    rule: String,
    enabled: bool,
}

/// What `args` ask for and the state the item is in now. Refuses a request that would change nothing.
async fn plan(
    dispatch: &dyn AdminDispatch,
    tool: &str,
    args: &Value,
) -> Result<(Item, bool, bool), ToolError> {
    let (item, wanted) = match tool {
        ADD_WORD | REMOVE_WORD => {
            let args: WordArgs =
                serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
            let word = args.word.trim().to_owned();
            if word.is_empty() || word.chars().any(char::is_whitespace) {
                return Err(invalid("a dictionary entry is one word"));
            }
            (Item::Word(word), tool == ADD_WORD)
        }
        _ => {
            let args: RuleArgs =
                serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
            (Item::Rule(args.rule), args.enabled)
        }
    };
    let now = state(dispatch, &item).await?;
    if now == wanted {
        return Err(invalid(match (&item, wanted) {
            (Item::Word(word), true) => format!("`{word}` is already in the dictionary"),
            (Item::Word(word), false) => format!("`{word}` is not in the dictionary"),
            (Item::Rule(rule), true) => format!("the rule `{rule}` is already on"),
            (Item::Rule(rule), false) => format!("the rule `{rule}` is already off"),
        }));
    }
    Ok((item, now, wanted))
}

struct Change {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Change {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            plan(&*self.dispatch, self.descriptor.name.as_str(), args)
                .await
                .map(|_| ())
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let tool = self.descriptor.name.as_str();
            within_daily_limit(&self.pool).await?;
            let (item, was, wanted) = plan(&*self.dispatch, tool, &args).await?;
            send(
                &*self.dispatch,
                &context,
                request(&item, wanted),
                "changing the checker",
                "the checker has no such entry",
            )
            .await?;
            let entry = journal_change(
                &self.pool,
                &context,
                tool,
                (SIDE, item.name()),
                &item.side(was),
                &item.side(wanted),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "changed": item.name(), "on": wanted, "journal": entry }),
            ))
        })
    }
}

fn descriptor(
    name: &str,
    description: &str,
    schema: Value,
    without_card: bool,
) -> Result<ToolDescriptor, IdError> {
    Ok(ToolDescriptor {
        name: ToolName::new(name)?,
        description: format!("{description} {}", asks_words(without_card)),
        input_schema: schema,
        effect: EffectClass::Propose,
        site: Site::Server,
        timeout_ms: TIMEOUT_MS,
        output_cap_bytes: OUTPUT_CAP_BYTES,
        idempotency: Idempotency::Keyed,
        requires_owner: !without_card,
        owner_when_tainted: without_card,
    })
}

/// The pack's tools, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
    without_card: bool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let word = json!({
        "type": "object",
        "properties": { "word": { "type": "string", "description": "One word, spelled as it should be accepted" } },
        "required": ["word"]
    });
    [
        descriptor(
            ADD_WORD,
            "Proposes adding a word to the owner's dictionary, so the grammar checker stops marking it as a mistake.",
            word.clone(),
            without_card,
        )?,
        descriptor(
            REMOVE_WORD,
            "Proposes removing a word from the owner's dictionary, so the checker marks it again.",
            word,
            without_card,
        )?,
        descriptor(
            SET_RULE,
            "Proposes switching one of the grammar checker's rules on or off. Read the rule names with admin.read grammar.settings.",
            json!({
                "type": "object",
                "properties": {
                    "rule": { "type": "string", "description": "The rule's name, as grammar.settings lists it" },
                    "enabled": { "type": "boolean" }
                },
                "required": ["rule", "enabled"]
            }),
            without_card,
        )?,
    ]
    .into_iter()
    .map(|descriptor| {
        Ok(Arc::new(Change {
            descriptor,
            dispatch: dispatch.clone(),
            pool: pool.clone(),
        }) as Arc<dyn Tool>)
    })
    .collect()
}

/// The longest passage `grammar.check` takes: a post's section, not a book.
const CHECK_MAX_CHARS: usize = 20_000;
/// How many issues one answer lists; the rest are counted.
const CHECK_MAX_ISSUES: usize = 40;

/// `grammar.check` (T0, read-only): runs the writing checker, with the owner's dictionary and switched-off rules, on a
/// passage and lists what it finds with each span's text and its suggested fix, so a fix can be proposed with
/// `docs.replace_text`. Local and free: Harper runs in-process.
struct Check {
    descriptor: ToolDescriptor,
    pool: PgPool,
}

#[derive(Deserialize)]
struct CheckArgs {
    text: String,
}

impl Tool for Check {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let CheckArgs { text } =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            if text.trim().is_empty() {
                return Err(invalid("`text` is empty"));
            }
            if text.chars().count() > CHECK_MAX_CHARS {
                return Err(invalid(format!(
                    "`text` is over {CHECK_MAX_CHARS} characters; check one section at a time"
                )));
            }
            let profile = PgGrammarSettings::new(self.pool.clone())
                .profile()
                .await
                .map_err(|error| failed(error.to_string()))?;
            let checked = text.clone();
            let issues =
                tokio::task::spawn_blocking(move || HarperChecker::check_with(&checked, &profile))
                    .await
                    .map_err(|_| failed("the check was interrupted"))?;
            let listed: Vec<Value> = issues
                .iter()
                .take(CHECK_MAX_ISSUES)
                .map(|issue| {
                    let quote: String = text
                        .chars()
                        .skip(issue.start)
                        .take(issue.end.saturating_sub(issue.start))
                        .collect();
                    json!({
                        "quote": quote,
                        "kind": issue.kind,
                        "rule": issue.rule,
                        "message": issue.message,
                        "fix": issue.fix,
                    })
                })
                .collect();
            Ok(ToolOutput::content(json!({
                "issues": listed,
                "total": issues.len(),
                "note": if issues.is_empty() {
                    "the checker found nothing; it does not judge style or facts"
                } else {
                    "suggestions from a rule-based checker, some of them wrong; the quote is the exact words to replace"
                },
            })))
        })
    }
}

/// The checker's read-only tool, registered at T0 apart from the dictionary tools above (a pack has one tier).
pub fn read_tools(pool: &PgPool) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Check {
        descriptor: ToolDescriptor {
            name: ToolName::new(CHECK)?,
            description: "Runs the writing checker (grammar, spelling, repeated words) on a passage, with the owner's \
                          dictionary and rules applied, and lists each issue with the exact words, a message and a suggested \
                          fix. Free and offline. Use it before proposing a wording fix; copy the quote exactly into \
                          docs.replace_text. It does not judge style, tone or facts."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": { "text": { "type": "string", "description": "The passage to check, plain text" } },
                "required": ["text"]
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: 8 * 1024,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        pool: pool.clone(),
    })])
}
