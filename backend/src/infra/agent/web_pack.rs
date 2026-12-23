//! `web.research`: the owner's assistant hands a question to a helper that reads the web (docs/AGENT-PLAN.md §54) and gets
//! back what it found, with links and quotes.
//!
//! Anything on a page may be written to steer whoever reads it. So the run that reads pages is not the owner's run: it has
//! three tools (`web.search`, `web.open`, `web.keep`), knows the question and nothing else, and can open only addresses it
//! was shown. The owner's run gets the outcome as outside text, after which everything that acts asks the owner first, a
//! second `web.research` included, because by then a page may be the one asking.

mod desk;

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use agent_core::{
    EffectClass, IdError, Idempotency, Limits, RunId, RunState, Site, ToolDescriptor, ToolName,
    Usage,
};
use agent_ports::{
    BoxFuture, BudgetLeft, CancellationToken, Progress, Tool, ToolContext, ToolError, ToolOutput,
};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use url::Url;
use uuid::Uuid;

pub use desk::{Depth, Finding, NotOpened, Report, Source};
use desk::{Desk, Kept, Opening, addresses_in, parse_address};

use super::docs_pack::{failed, invalid};
use super::helpers::{Helper, LateHelpers, Task};
use crate::infra::reference_lookup::search_phrase;
use crate::infra::web::{Field, Web};

/// The domain the tools are declared in, which the owner can switch off.
pub const PACK: &str = "web";
/// The tool the owner's assistant has.
pub const RESEARCH: &str = "web.research";

const MAX_QUESTION_CHARS: usize = 600;
const MAX_GIVEN_ADDRESSES: usize = 6;
const MAX_ANSWER_CHARS: usize = 8_000;
/// The parts of what the asking run has left that a helper may use. Money and time are the asking run's; steps and tokens
/// are the helper's own, because reading pages takes many of both and costs little.
const SHARE_OF_COST_PERCENT: u64 = 60;
const SHARE_OF_TIME_PERCENT: u64 = 70;
/// With less than this left there is no time to search, read and answer.
const LEAST_TIME_MS: u64 = 20_000;
const QUICK_STEPS: u32 = 12;
/// Longer than the helper's own wall clock, so its limits end it and not this tool's timeout.
const RESEARCH_TIMEOUT_MS: u32 = 270_000;
const SEARCH_TIMEOUT_MS: u32 = 30_000;
const OPEN_TIMEOUT_MS: u32 = 45_000;
const KEEP_TIMEOUT_MS: u32 = 5_000;
/// Room for the longest window in any script, so a result is never put away where the helper has no tool to read it.
const OUTPUT_CAP_BYTES: u32 = 64 * 1024;

/// One question to look into.
pub struct Inquiry<'a> {
    pub question: &'a str,
    /// Pages to start from, when the asker has them.
    pub addresses: Vec<Url>,
    pub depth: Depth,
    /// The run that asks, when one does.
    pub parent: Option<RunId>,
    pub budget: BudgetLeft,
    pub cancel: &'a CancellationToken,
    /// Told what is being searched and read, and shown the pages as they are read.
    pub progress: Progress,
}

/// The work of one helper run, laid ready before it starts.
struct Session {
    desk: Mutex<Desk>,
    progress: Progress,
}

impl Session {
    fn desk(&self) -> MutexGuard<'_, Desk> {
        self.desk.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Shows whoever asked the pages read so far.
    fn show_read(&self) {
        let items: Vec<Value> = self
            .desk()
            .sources()
            .map(|source| json!({ "label": source.title, "detail": source.host, "href": source.url }))
            .collect();
        self.progress
            .partial(json!({ "title": "Read so far", "items": items }));
    }
}

/// Research on the web: the helper starter, the web it reads, and the sessions going on.
pub struct Research {
    helpers: Arc<LateHelpers>,
    web: Arc<dyn Web>,
    sessions: Mutex<HashMap<RunId, Arc<Session>>>,
}

/// Clears a session away however its run ended.
struct Open<'a> {
    research: &'a Research,
    run: RunId,
}

impl Drop for Open<'_> {
    fn drop(&mut self) {
        self.research.sessions().remove(&self.run);
    }
}

impl Research {
    pub fn new(helpers: Arc<LateHelpers>, web: Arc<dyn Web>) -> Self {
        Self {
            helpers,
            web,
            sessions: Mutex::default(),
        }
    }

    /// What opens a page: public addresses only, robots.txt, the owner's list of sites to leave alone.
    pub fn reader(&self) -> &dyn Web {
        &*self.web
    }

    fn sessions(&self) -> MutexGuard<'_, HashMap<RunId, Arc<Session>>> {
        self.sessions.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn session(&self, run: RunId) -> Result<Arc<Session>, ToolError> {
        self.sessions()
            .get(&run)
            .cloned()
            .ok_or_else(|| failed("no research is open for this run"))
    }

    fn open_session(&self, run: RunId, desk: Desk, progress: Progress) -> (Arc<Session>, Open<'_>) {
        let session = Arc::new(Session {
            desk: Mutex::new(desk),
            progress,
        });
        self.sessions().insert(run, session.clone());
        (
            session,
            Open {
                research: self,
                run,
            },
        )
    }

    /// Looks into a question with a helper run. Pages it read and findings it kept come back even when it could not finish.
    pub async fn look_into(&self, inquiry: Inquiry<'_>) -> Result<(Report, Usage), ToolError> {
        let question = inquiry.question.trim();
        if question.is_empty() || question.chars().count() > MAX_QUESTION_CHARS {
            return Err(invalid(format!(
                "the question must be 1 to {MAX_QUESTION_CHARS} characters"
            )));
        }
        let mut given = inquiry.addresses;
        given.extend(addresses_in(question));
        given.truncate(MAX_GIVEN_ADDRESSES);
        let id = RunId(Uuid::now_v7());
        let (session, _open) =
            self.open_session(id, Desk::new(inquiry.depth, &given), inquiry.progress);
        let task = task_text(question, &given, inquiry.depth);
        let ended = self
            .helpers
            .ready()?
            .run(
                Task {
                    id,
                    helper: Helper::Web,
                    parent: inquiry.parent,
                    question: &task,
                    cancel: inquiry.cancel,
                },
                |own| share(own, inquiry.budget, inquiry.depth),
                |_| {},
            )
            .await;
        let desk = session.desk();
        match ended {
            Ok(ended) => {
                let answer: String = ended.answer.chars().take(MAX_ANSWER_CHARS).collect();
                Ok((
                    desk.report(&answer, ended.state == RunState::Done),
                    ended.usage,
                ))
            }
            // What was read before the helper was lost is still true.
            Err(error) if desk.sources().next().is_some() && !inquiry.cancel.is_cancelled() => {
                let mut report = desk.report("", false);
                report.notes.push(error.message);
                Ok((report, Usage::default()))
            }
            Err(error) => Err(error),
        }
    }
}

/// The helper's own limits, held to the asking run's money and time.
fn share(own: Limits, left: BudgetLeft, depth: Depth) -> Option<Limits> {
    let part = |left: u64, percent: u64| left.saturating_mul(percent) / 100;
    let limits = Limits {
        max_steps: match depth {
            Depth::Quick => own.max_steps.min(QUICK_STEPS),
            Depth::Thorough => own.max_steps,
        },
        max_cost_micros: own
            .max_cost_micros
            .min(part(left.cost_micros, SHARE_OF_COST_PERCENT)),
        max_wall_ms: own
            .max_wall_ms
            .min(part(left.wall_ms, SHARE_OF_TIME_PERCENT)),
        ..own
    };
    (limits.max_cost_micros > 0 && limits.max_wall_ms >= LEAST_TIME_MS).then_some(limits)
}

fn task_text(question: &str, given: &[Url], depth: Depth) -> String {
    let mut text = format!(
        "Today is {}. You may make {} searches and open {} pages.",
        time::OffsetDateTime::now_utc().date(),
        depth.searches(),
        depth.pages(),
    );
    if !given.is_empty() {
        text.push_str("\nPages to start from:");
        for address in given {
            text.push_str("\n- ");
            text.push_str(address.as_str());
        }
    }
    text.push_str("\n\nThe question: ");
    text.push_str(question);
    text
}

/// What a helper is told when something could not be done. It is an answer and not a tool failure: a site that does not
/// answer is part of the work, and must not end the run.
fn not_done(why: &str, session: &Session) -> ToolOutput {
    ToolOutput::outside(json!({ "not_done": why, "left": session.desk().left() }))
}

fn parsed<T: DeserializeOwned>(args: Value) -> Result<T, ToolError> {
    serde_json::from_value(args).map_err(|error| invalid(error.to_string()))
}

#[derive(Deserialize)]
struct ResearchArgs {
    question: String,
    #[serde(default)]
    urls: Vec<String>,
    #[serde(default)]
    depth: Depth,
}

async fn research(
    research: &Research,
    context: ToolContext,
    args: ResearchArgs,
) -> Result<ToolOutput, ToolError> {
    let addresses = args
        .urls
        .iter()
        .map(|address| {
            parse_address(address)
                .ok_or_else(|| invalid(format!("`{address}` is not a web address")))
        })
        .collect::<Result<_, _>>()?;
    let (report, spent) = research
        .look_into(Inquiry {
            question: &args.question,
            addresses,
            depth: args.depth,
            parent: Some(context.run),
            budget: context.budget,
            cancel: &context.cancel,
            progress: context.progress,
        })
        .await?;
    let report = serde_json::to_value(report).map_err(|error| failed(error.to_string()))?;
    // Only the money: the tokens went through the helper's context, and counting them here would end a run whose own
    // context is nearly empty.
    Ok(ToolOutput::outside(report).spending(Usage {
        cost_micros: spent.cost_micros,
        ..Usage::default()
    }))
}

/// The free indexes match every word, so a search that found nothing was mostly too long.
const NOTHING_FOUND: &str = "nothing matched all of these words: search again for the name of the thing alone, or with one more word";

#[derive(Deserialize)]
struct SearchArgs {
    query: String,
    #[serde(default)]
    field: Field,
}

async fn search(
    research: &Research,
    context: ToolContext,
    args: SearchArgs,
) -> Result<ToolOutput, ToolError> {
    let session = research.session(context.run)?;
    let Some(phrase) = search_phrase(&args.query) else {
        return Ok(not_done("search for 3 to 200 characters", &session));
    };
    let taken = session.desk().take_search(&phrase);
    if let Err(why) = taken {
        return Ok(not_done(&why, &session));
    }
    session.progress.note(format!("Searching: {phrase}"));
    let hits = match research.web.search(&phrase, args.field).await {
        Ok(hits) => hits,
        Err(why) => return Ok(not_done(&why, &session)),
    };
    let mut desk = session.desk();
    desk.found(&hits.pages, hits.note);
    let results: Vec<Value> = hits
        .pages
        .iter()
        .map(|page| {
            json!({
                "title": page.title,
                "url": page.url,
                "author": page.author,
                "year": page.year,
                "from": page.source,
                "summary": page.summary,
            })
        })
        .collect();
    let note = [hits.note, results.is_empty().then_some(NOTHING_FOUND)]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>();
    Ok(ToolOutput::outside(json!({
        "results": results,
        "note": note.join("; "),
        "left": desk.left(),
    })))
}

#[derive(Deserialize)]
struct OpenArgs {
    url: String,
    #[serde(default)]
    from: usize,
    find: Option<String>,
}

async fn open(
    research: &Research,
    context: ToolContext,
    args: OpenArgs,
) -> Result<ToolOutput, ToolError> {
    let session = research.session(context.run)?;
    let opening = session.desk().opening(&args.url);
    match opening {
        Err(why) => return Ok(not_done(&why, &session)),
        Ok(Opening::AlreadyRead) => {}
        Ok(Opening::Fetch(url)) => {
            session
                .progress
                .note(format!("Reading {}", url.host_str().unwrap_or_default()));
            match research.web.open(&url).await {
                Ok(page) => session.desk().opened(&url, page),
                Err(why) => {
                    session.desk().failed(&url, &why);
                    return Ok(not_done(&why, &session));
                }
            }
            session.show_read();
        }
    }
    let shown = session
        .desk()
        .show(&args.url, args.from, args.find.as_deref());
    Ok(match shown {
        Ok(shown) => ToolOutput::outside(shown),
        Err(why) => not_done(&why, &session),
    })
}

#[derive(Deserialize)]
struct KeepArgs {
    items: Vec<Kept>,
}

async fn keep(
    research: &Research,
    context: ToolContext,
    args: KeepArgs,
) -> Result<ToolOutput, ToolError> {
    let session = research.session(context.run)?;
    let mut desk = session.desk();
    let mut kept = 0;
    let mut refused = Vec::new();
    for item in &args.items {
        match desk.keep(item) {
            Ok(()) => kept += 1,
            Err(why) => refused.push(json!({ "finding": item.finding, "why": why })),
        }
    }
    Ok(ToolOutput::outside(json!({
        "kept": kept,
        "refused": refused,
        "left": desk.left(),
    })))
}

type Answer<'a> = BoxFuture<'a, Result<ToolOutput, ToolError>>;

struct WebTool {
    descriptor: ToolDescriptor,
    research: Arc<Research>,
    run: for<'a> fn(&'a Research, ToolContext, Value) -> Answer<'a>,
}

impl Tool for WebTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(&'a self, context: ToolContext, args: Value) -> Answer<'a> {
        (self.run)(&self.research, context, args)
    }
}

fn descriptor(
    name: &str,
    description: &str,
    input_schema: Value,
    timeout_ms: u32,
) -> Result<ToolDescriptor, IdError> {
    Ok(ToolDescriptor {
        name: ToolName::new(name)?,
        description: description.to_owned(),
        input_schema,
        effect: EffectClass::Read,
        site: Site::Server,
        timeout_ms,
        output_cap_bytes: OUTPUT_CAP_BYTES,
        idempotency: Idempotency::Natural,
        requires_owner: false,
        owner_when_tainted: false,
    })
}

/// The tool the owner's assistant has.
pub fn owner_tools(research_desk: Arc<Research>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let mut asks = descriptor(
        RESEARCH,
        "Sends a question to a helper that searches the web, reads pages and compares them, and sends back an answer with \
         findings, exact quotes and the pages they are on. Use it for anything that needs a source outside this site: a \
         fact to check, what is current, how others explain something, a page the owner names. The helper sees only what \
         you write here, so make the question complete, and never put private or unpublished text in it: its words go to \
         search services. One question per call.",
        json!({
            "type": "object",
            "properties": {
                "question": {
                    "type": "string",
                    "maxLength": MAX_QUESTION_CHARS,
                    "description": "What to find out, complete without this conversation."
                },
                "urls": {
                    "type": "array",
                    "items": { "type": "string" },
                    "maxItems": MAX_GIVEN_ADDRESSES,
                    "description": "Pages to read first, when the owner named some."
                },
                "depth": {
                    "type": "string",
                    "enum": ["quick", "thorough"],
                    "description": "quick: one fact or one page, under a minute. thorough: several sources compared, a few minutes."
                }
            },
            "required": ["question"]
        }),
        RESEARCH_TIMEOUT_MS,
    )?;
    // Once a page has been read, the next question may be that page's idea, and its words leave this server.
    asks.owner_when_tainted = true;
    Ok(vec![Arc::new(WebTool {
        descriptor: asks,
        research: research_desk,
        run: |desk, context, args| {
            Box::pin(async move { research(desk, context, parsed(args)?).await })
        },
    })])
}

/// The tools of the helper that reads the web, and all it has.
pub fn helper_tools(research_desk: Arc<Research>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let tool = |descriptor, run| {
        Arc::new(WebTool {
            descriptor,
            research: research_desk.clone(),
            run,
        }) as Arc<dyn Tool>
    };
    Ok(vec![
        tool(
            descriptor(
                "web.search",
                "Searches the web and returns titles, addresses and short summaries. Use two to four telling words, the name \
                 of the thing first.",
                json!({
                    "type": "object",
                    "properties": {
                        "query": { "type": "string", "maxLength": 200 },
                        "field": {
                            "type": "string",
                            "enum": ["web", "papers", "docs"],
                            "description": "papers: arXiv, OpenAlex and RFCs. docs: MDN, docs.rs and RFCs. web (the default): everything else."
                        }
                    },
                    "required": ["query"]
                }),
                SEARCH_TIMEOUT_MS,
            )?,
            |desk, context, args| {
                Box::pin(async move { search(desk, context, parsed(args)?).await })
            },
        ),
        tool(
            descriptor(
                "web.open",
                "Reads a page as text. Only addresses from the question, a search result or a page you opened. A long page comes \
                 in parts: ask again with `from` (the last `until`) or with `find` to go to certain words. That costs no page.",
                json!({
                    "type": "object",
                    "properties": {
                        "url": { "type": "string" },
                        "from": { "type": "integer", "minimum": 0 },
                        "find": { "type": "string", "description": "A few words to go to." }
                    },
                    "required": ["url"]
                }),
                OPEN_TIMEOUT_MS,
            )?,
            |desk, context, args| Box::pin(async move { open(desk, context, parsed(args)?).await }),
        ),
        tool(
            descriptor(
                "web.keep",
                "Keeps findings for whoever asked. Each needs the page's address and 12 to 400 characters copied exactly from \
                 it; a quote that is not on the page is refused.",
                json!({
                    "type": "object",
                    "properties": {
                        "items": {
                            "type": "array",
                            "minItems": 1,
                            "maxItems": 10,
                            "items": {
                                "type": "object",
                                "properties": {
                                    "url": { "type": "string" },
                                    "finding": { "type": "string", "description": "What the page tells us, in one sentence of your own." },
                                    "quote": { "type": "string", "maxLength": 400 }
                                },
                                "required": ["url", "finding", "quote"]
                            }
                        }
                    },
                    "required": ["items"]
                }),
                KEEP_TIMEOUT_MS,
            )?,
            |desk, context, args| Box::pin(async move { keep(desk, context, parsed(args)?).await }),
        ),
    ])
}

#[cfg(test)]
mod tests;
