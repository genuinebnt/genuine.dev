//! Writes due jobs, one section at a time. Each section is saved as it is finished, so a restart, a pause or a provider's
//! limit loses at most the section in hand.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use agent_core::{CallId, ToolErrorClass};
use agent_ports::{BoxFuture, CancellationToken, Progress, Signal, ToolError};
use futures_util::StreamExt;
use render::{MarkdownRenderer, NoLinkTargets, Renderer};
use serde_json::{Value, json};
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::Notify;
use uuid::Uuid;

use super::honest;
use super::prompts::{self, SectionAsk};
use super::sources::{self, Reader, WebReader};
use super::store::{self, Job, SectionState};
use crate::app::ports::{AiMessage, AiRequest, Role};
use crate::app::writing;
use crate::domain::AiFeature;
use crate::domain::Slug;
use crate::domain::drafting::{JobEvent, JobState, Make};
use crate::error::AppError;
use crate::infra::agent::admin_pack::AdminDispatch;
use crate::infra::agent::docs_pack::{self, Addition};
use crate::infra::agent::domains::AgentDomains;
use crate::infra::agent::drafts_pack;
use crate::infra::agent::web_pack::Report;
use crate::infra::ai::{self, Streamed};
use crate::infra::ai_usage::{self, Call};
use crate::infra::outline::outline;

/// The job's key on the Background jobs page.
pub const JOB_KEY: &str = "drafting";
/// How long a model may say nothing before the answer is given up on.
const SILENCE: Duration = Duration::from_secs(180);
const DOCS: &str = "/api/admin/docs";
/// A section shorter than this is an answer that went wrong.
const MIN_WORDS: usize = 30;
/// How many answers are asked for before a section goes in without the figure that cannot be drawn, or not at all.
const TRIES: usize = 2;
/// How many slugs are tried before a title is given up on.
const SLUG_TRIES: u32 = 50;
const FIRST_WAIT: Duration = Duration::from_secs(2 * 60);
const LONGEST_WAIT: Duration = Duration::from_secs(60 * 60);
/// How often a provider that is failing, not limiting, is tried again before the job waits for the owner.
const RETRIES_BY_ITSELF: i32 = 3;

/// The model that writes. `heard` gets the answer piece by piece as it arrives.
pub trait Writer: Send + Sync {
    fn write<'a>(
        &'a self,
        request: AiRequest,
        heard: &'a (dyn Fn(&str) + Send + Sync),
    ) -> BoxFuture<'a, Result<String, AppError>>;
}

/// The model set up in Settings → AI, counted and capped like the assistant's other calls.
pub struct ConfiguredWriter(pub PgPool);

impl Writer for ConfiguredWriter {
    fn write<'a>(
        &'a self,
        request: AiRequest,
        heard: &'a (dyn Fn(&str) + Send + Sync),
    ) -> BoxFuture<'a, Result<String, AppError>> {
        Box::pin(async move {
            let settings = ai::load_settings(&self.0).await?;
            ai_usage::admit(&self.0, AiFeature::Agent).await?;
            let call = Call::owners(&self.0, AiFeature::Agent, "Wrote a section of a draft");
            let mut answer = ai::stream(&settings, request, &call).await?;
            let mut text = String::new();
            while let Some(step) = tokio::time::timeout(SILENCE, answer.next())
                .await
                .map_err(|_| AppError::Ai("the model stopped answering".to_owned()))?
            {
                match step? {
                    Streamed::Text(piece) => {
                        heard(&piece);
                        text.push_str(&piece);
                    }
                    Streamed::Finished(_) => {}
                }
            }
            Ok(text)
        })
    }
}

/// The owner's way into the app's routes, for work that goes on after the request that asked for it.
pub trait Ports: Send + Sync {
    fn owner(&self, owner: Uuid) -> Result<Arc<dyn AdminDispatch>, AppError>;
}

/// The section being written, for whoever is watching.
#[derive(Debug, Clone, serde::Serialize)]
pub struct Live {
    pub part: i32,
    pub position: i32,
    #[serde(with = "time::serde::rfc3339")]
    pub since: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub heard_at: OffsetDateTime,
    pub text: String,
    /// What is being looked up on the web for the part, before its first section is written.
    pub reading: Option<String>,
}

/// What the worker shares with the routes: the words as they come in. Nothing here needs to outlive the process.
#[derive(Default)]
pub struct Desk {
    live: Mutex<HashMap<Uuid, Live>>,
    halts: Mutex<HashMap<Uuid, Arc<Notify>>>,
}

impl Desk {
    pub fn live(&self, job: Uuid) -> Option<Live> {
        self.lock().get(&job).cloned()
    }

    /// Gives up on the answer being written for `job`, when it has just been paused or stopped.
    pub fn halt(&self, job: Uuid) {
        if let Some(halted) = held(&self.halts).get(&job) {
            halted.notify_one();
        }
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<Uuid, Live>> {
        held(&self.live)
    }

    fn begin(&self, job: Uuid, part: i32, position: i32) -> Arc<Notify> {
        let halted = Arc::new(Notify::new());
        held(&self.halts).insert(job, halted.clone());
        let now = OffsetDateTime::now_utc();
        self.lock().insert(
            job,
            Live {
                part,
                position,
                since: now,
                heard_at: now,
                text: String::new(),
                reading: None,
            },
        );
        halted
    }

    fn reading(&self, job: Uuid, doing: Option<String>) {
        if let Some(live) = self.lock().get_mut(&job) {
            live.reading = doing;
            live.heard_at = OffsetDateTime::now_utc();
        }
    }

    fn heard(&self, job: Uuid, piece: &str) {
        if let Some(live) = self.lock().get_mut(&job) {
            live.text.push_str(piece);
            live.heard_at = OffsetDateTime::now_utc();
        }
    }

    fn end(&self, job: Uuid) {
        self.lock().remove(&job);
        held(&self.halts).remove(&job);
    }
}

fn held<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// What the server holds for drafting: who writes, who reads up on a part first, and the words as they come in.
#[derive(Clone)]
pub struct Drafting {
    pub writer: Arc<dyn Writer>,
    pub reader: Arc<dyn Reader>,
    pub desk: Arc<Desk>,
}

impl Drafting {
    pub fn new(pool: PgPool, domains: Arc<AgentDomains>) -> Self {
        Self {
            reader: Arc::new(WebReader {
                pool: pool.clone(),
                domains,
            }),
            writer: Arc::new(ConfiguredWriter(pool)),
            desk: Arc::default(),
        }
    }
}

#[derive(Clone)]
pub struct Worker {
    pub pool: PgPool,
    pub desk: Arc<Desk>,
    pub writer: Arc<dyn Writer>,
    pub reader: Arc<dyn Reader>,
    pub ports: Arc<dyn Ports>,
}

/// Why a section was not written.
enum Trouble {
    /// The model's answer could not be used, twice: this section fails and the job goes on.
    Section(String),
    /// Nothing more can be written for now.
    Job(AppError),
    /// Nothing more can be written until the owner does something.
    Owner(String),
}

impl From<AppError> for Trouble {
    fn from(error: AppError) -> Self {
        Trouble::Job(error)
    }
}

impl From<sqlx::Error> for Trouble {
    fn from(error: sqlx::Error) -> Self {
        Trouble::Job(error.into())
    }
}

impl From<ToolError> for Trouble {
    /// A refusal is about the draft (published, removed, edited past recognition), which only the owner can settle.
    fn from(error: ToolError) -> Self {
        match error.class {
            ToolErrorClass::InvalidInput => Trouble::Owner(error.message),
            _ => Trouble::Job(AppError::Ai(error.message)),
        }
    }
}

impl Worker {
    /// Writes until nothing is due, and says how much that was.
    pub async fn run_due(&self) -> Result<String, AppError> {
        let mut sections = 0_u32;
        while let Some(id) = store::due(&self.pool).await? {
            if self.step(id).await? {
                sections += 1;
            }
        }
        Ok(match sections {
            0 => String::new(),
            1 => "1 section written".to_owned(),
            many => format!("{many} sections written"),
        })
    }

    /// Writes the next section of `job`, or closes the job when none is left. `true` when a section was written.
    pub async fn step(&self, id: Uuid) -> Result<bool, AppError> {
        let Some(job) = store::get(&self.pool, id).await? else {
            return Ok(false);
        };
        let Some(next) = job.next_section() else {
            self.close(&job).await?;
            return Ok(false);
        };
        let (part, position) = (next.part, next.position);
        store::mark_section(
            &self.pool,
            id,
            part,
            position,
            SectionState::Writing,
            0,
            None,
        )
        .await?;
        let halted = self.desk.begin(id, part, position);
        let written = self.write(&job, part, position, &halted).await;
        self.desk.end(id);
        match written {
            Ok(Some((words, note))) => {
                store::mark_section(
                    &self.pool,
                    id,
                    part,
                    position,
                    SectionState::Done,
                    words,
                    note.as_deref(),
                )
                .await?;
                store::set_waits(&self.pool, id, 0).await?;
                Ok(true)
            }
            // Paused or stopped while the model was writing: what it wrote is dropped.
            Ok(None) => {
                self.put_back(id, part, position).await?;
                Ok(false)
            }
            Err(Trouble::Section(why)) => {
                store::mark_section(
                    &self.pool,
                    id,
                    part,
                    position,
                    SectionState::Failed,
                    0,
                    Some(&why),
                )
                .await?;
                Ok(false)
            }
            Err(Trouble::Owner(why)) => {
                self.put_back(id, part, position).await?;
                self.pause(&job, &why, None).await?;
                Ok(false)
            }
            Err(Trouble::Job(error)) => {
                self.put_back(id, part, position).await?;
                self.wait_out(&job, error).await?;
                Ok(false)
            }
        }
    }

    async fn put_back(&self, job: Uuid, part: i32, position: i32) -> Result<(), AppError> {
        store::mark_section(
            &self.pool,
            job,
            part,
            position,
            SectionState::Waiting,
            0,
            None,
        )
        .await
    }

    /// Writes one section into its part's draft. `None` when the job stopped being written meanwhile.
    async fn write(
        &self,
        job: &Job,
        part: i32,
        position: i32,
        halted: &Notify,
    ) -> Result<Option<(i32, Option<String>)>, Trouble> {
        let dispatch = self.ports.owner(job.owner)?;
        let run = job.id.to_string();
        let (part_index, section_index) = (index(part)?, index(position)?);
        let heading = &job.plan.parts[part_index].sections[section_index].title;
        let slug = self.draft_of(job, part, dispatch.as_ref()).await?;
        let body = read_body(dispatch.as_ref(), &slug).await?;
        // Saved just before a crash, but not yet marked.
        if body.lines().any(|line| {
            line.strip_prefix("## ")
                .is_some_and(|text| text.trim() == heading)
        }) {
            return Ok(Some((0, None)));
        }
        let Some(research) = self.read_up(job, part, halted).await? else {
            return Ok(None);
        };
        let material = sources::as_material(&research);
        let request = prompts::section(&SectionAsk {
            brief: &job.brief,
            plan: &job.plan,
            part: part_index,
            position: section_index,
            so_far: &body,
            guidance: &job.guidance,
            material: material.as_deref(),
        });
        let Some(text) = self.ask(job.id, request, heading, halted).await? else {
            return Ok(None);
        };
        if store::get(&self.pool, job.id)
            .await?
            .is_none_or(|now| now.state != JobState::Writing)
        {
            return Ok(None);
        }
        let (text, references) = sources::linked(&text, &research);
        let given = [
            &job.brief.idea,
            &job.brief.notes,
            material.as_deref().unwrap_or_default(),
        ]
        .join("\n");
        let text = honest::with_unsourced_charts_marked(
            &honest::without_repeated_todos(&text, &body),
            &given,
        );
        let addition = Addition {
            markdown: &text,
            references,
            from_outside: material.is_some(),
            call: None,
        };
        docs_pack::append_to_draft(dispatch.as_ref(), &slug, addition, run).await?;
        let to_check = text
            .lines()
            .filter(|line| line.trim_start().starts_with("TODO:"))
            .count();
        let note = (to_check > 0).then(|| format!("{to_check} to check"));
        let words = i32::try_from(prose_words(&text)).unwrap_or(i32::MAX);
        Ok(Some((words, note)))
    }

    /// What was found on the web for a part, looked into once, before its first section. `None` when the job was paused or
    /// stopped meanwhile. Finding nothing never holds the writing up.
    async fn read_up(
        &self,
        job: &Job,
        part: i32,
        halted: &Notify,
    ) -> Result<Option<Report>, Trouble> {
        let part_index = index(part)?;
        if let Some(known) = job.research.get(part_index).cloned().flatten() {
            return Ok(Some(known));
        }
        let question = sources::question(&job.plan, part_index);
        let cancel = CancellationToken::new();
        let (progress, mut said) = Progress::channel();
        let call = CallId::new("reading").map_err(|error| AppError::Ai(error.to_string()))?;
        self.desk
            .reading(job.id, Some("Looking for sources".to_owned()));
        let mut reading = self
            .reader
            .read_up(&question, &cancel, progress.for_call(call));
        let found = loop {
            tokio::select! {
                found = &mut reading => break found,
                Some(report) = said.recv() => {
                    if let Signal::Progress { note, .. } = report.signal {
                        self.desk.reading(job.id, Some(note));
                    }
                }
                () = halted.notified() => {
                    cancel.cancel();
                    // The helper is told to stop through this future, so it is seen to its end.
                    let _ = reading.await;
                    return Ok(None);
                }
            }
        };
        self.desk.reading(job.id, None);
        let report = match found {
            Ok(report) => report.unwrap_or_default(),
            // Nothing could be written now either, so the job waits and the part is looked into when it goes on.
            Err(error @ (AppError::AiPaused(_) | AppError::AiRateLimited(_))) => {
                return Err(error.into());
            }
            Err(error) => {
                tracing::warn!(job = %job.id, %error, "a part is written without web research");
                Report {
                    notes: vec![error.to_string()],
                    ..Report::default()
                }
            }
        };
        store::set_research(&self.pool, job.id, part, &report).await?;
        Ok(Some(report))
    }

    /// Asks for a section, and again with the reasons when the answer cannot go into a draft. When the last answer still has a
    /// figure that cannot be drawn, the section goes in without it. `None` when the job was paused or stopped before the answer was in.
    async fn ask(
        &self,
        job: Uuid,
        mut request: AiRequest,
        heading: &str,
        halted: &Notify,
    ) -> Result<Option<String>, Trouble> {
        let mut refused = Refusal::from("");
        for _ in 0..TRIES {
            let heard = |piece: &str| self.desk.heard(job, piece);
            let answer = tokio::select! {
                answer = self.writer.write(request.clone(), &heard) => answer?,
                () = halted.notified() => return Ok(None),
            };
            match judged(heading, &answer) {
                Ok(text) => return Ok(Some(text)),
                Err(why) => refused = why,
            }
            request.messages.push(AiMessage {
                role: Role::Assistant,
                content: answer,
            });
            request.messages.push(AiMessage {
                role: Role::User,
                content: format!(
                    "That cannot go into the draft: {} Write the whole section again.",
                    refused.why
                ),
            });
            if let Some(live) = self.desk.lock().get_mut(&job) {
                live.text.clear();
            }
        }
        match refused.without_its_figures {
            Some(text) => Ok(Some(text)),
            None => Err(Trouble::Section(refused.why)),
        }
    }

    /// The draft of a part, made when its first section is about to be written.
    async fn draft_of(
        &self,
        job: &Job,
        part: i32,
        dispatch: &dyn AdminDispatch,
    ) -> Result<String, Trouble> {
        let part_index = index(part)?;
        let planned = &job.plan.parts[part_index];
        let title = match job.plan.make {
            Make::Article => &job.plan.title,
            Make::Series | Make::Wiki => &planned.title,
        };
        let slug = match job.slugs.get(part_index).cloned().flatten() {
            Some(slug) => slug,
            None => {
                let slug = free_slug(dispatch, title).await?;
                // Kept before the draft is made, so a crash in between cannot make a second one.
                store::set_slug(&self.pool, job.id, part, &slug).await?;
                slug
            }
        };
        if exists(dispatch, &slug).await? {
            return Ok(slug);
        }
        if job
            .sections
            .iter()
            .any(|section| section.part == part && section.state == SectionState::Done)
        {
            return Err(Trouble::Owner(format!("the draft “{title}” was removed")));
        }
        let series = (job.plan.make == Make::Series)
            .then(|| json!({ "name": job.plan.title, "part": part + 1, "label": null }));
        let kind = match job.plan.make {
            Make::Wiki => "wiki",
            Make::Series | Make::Article => "post",
        };
        let mut metadata = json!({ "tags": planned.tags });
        if !job.plan.topic.is_empty() {
            metadata["topic"] = json!(job.plan.topic);
        }
        let request = json!({
            "slug": slug, "kind": kind, "title": title, "summary": planned.summary, "status": "draft",
            "scheduled_at": null, "body": "", "cover_image": null, "series": series,
            "metadata": metadata, "author": "assistant",
        });
        let (status, answer) = dispatch
            .post(DOCS.to_owned(), request, job.id.to_string())
            .await
            .map_err(AppError::Ai)?;
        if !(200..300).contains(&status) {
            return Err(Trouble::Owner(format!(
                "the draft “{title}” could not be made: {}",
                answer.as_str().unwrap_or("refused")
            )));
        }
        let made = read(dispatch, &slug).await?;
        drafts_pack::journal_new_part(&self.pool, job.id, &slug, &made).await?;
        Ok(slug)
    }

    async fn close(&self, job: &Job) -> Result<(), AppError> {
        if job.has_waiting() {
            let parts = job.stop_after.unwrap_or_default();
            let reason = match parts {
                1 => "Part 1 is written. Go on with the rest when you like.".to_owned(),
                many => {
                    format!(
                        "The first {many} parts are written. Go on with the rest when you like."
                    )
                }
            };
            return self.pause(job, &reason, None).await;
        }
        if let Some(done) = JobState::Writing.on(JobEvent::Finish) {
            store::move_state(&self.pool, job.id, JobState::Writing, done, None).await?;
        }
        Ok(())
    }

    async fn pause(
        &self,
        job: &Job,
        reason: &str,
        resume_at: Option<OffsetDateTime>,
    ) -> Result<(), AppError> {
        store::move_state(
            &self.pool,
            job.id,
            JobState::Writing,
            JobState::Paused,
            Some((reason, resume_at)),
        )
        .await?;
        Ok(())
    }

    /// Pauses for a failure of the model or the site, to try again later when waiting can help.
    async fn wait_out(&self, job: &Job, error: AppError) -> Result<(), AppError> {
        let (reason, by_itself) = match error {
            AppError::AiRateLimited(reason) => (reason, true),
            // Switched off, or the month's cap: only the owner changes that.
            AppError::AiPaused(reason) => (reason, false),
            other => {
                tracing::warn!(job = %job.id, error = %other, "a section could not be written");
                (other.to_string(), job.waits < RETRIES_BY_ITSELF)
            }
        };
        let resume_at = by_itself.then(|| OffsetDateTime::now_utc() + wait_after(job.waits));
        store::set_waits(&self.pool, job.id, job.waits.saturating_add(1)).await?;
        self.pause(job, &reason, resume_at).await
    }
}

fn wait_after(waits: i32) -> Duration {
    let doubled = u32::try_from(waits)
        .ok()
        .and_then(|waits| 2_u32.checked_pow(waits))
        .and_then(|times| FIRST_WAIT.checked_mul(times));
    doubled.map_or(LONGEST_WAIT, |wait| wait.min(LONGEST_WAIT))
}

fn index(number: i32) -> Result<usize, Trouble> {
    usize::try_from(number).map_err(|_| Trouble::Owner("the plan is out of step".to_owned()))
}

async fn free_slug(dispatch: &dyn AdminDispatch, title: &str) -> Result<String, Trouble> {
    let base = Slug::from_title(title)
        .or_else(|_| Slug::from_title("draft"))
        .map_err(|_| Trouble::Owner(format!("no address can be made from “{title}”")))?;
    for attempt in 1..=SLUG_TRIES {
        let candidate = match attempt {
            1 => base.as_str().to_owned(),
            n => format!("{}-{n}", base.as_str()),
        };
        if !exists(dispatch, &candidate).await? {
            return Ok(candidate);
        }
    }
    Err(Trouble::Owner(format!(
        "every address for “{title}” is taken"
    )))
}

async fn exists(dispatch: &dyn AdminDispatch, slug: &str) -> Result<bool, AppError> {
    let (status, _) = dispatch
        .get(format!("{DOCS}/{slug}"))
        .await
        .map_err(AppError::Ai)?;
    match status {
        200..=299 => Ok(true),
        404 => Ok(false),
        _ => Err(AppError::Ai(format!(
            "reading a draft failed with status {status}"
        ))),
    }
}

async fn read(dispatch: &dyn AdminDispatch, slug: &str) -> Result<Value, AppError> {
    let (status, doc) = dispatch
        .get(format!("{DOCS}/{slug}"))
        .await
        .map_err(AppError::Ai)?;
    match status {
        200..=299 => Ok(doc),
        _ => Err(AppError::Ai(format!(
            "reading a draft failed with status {status}"
        ))),
    }
}

async fn read_body(dispatch: &dyn AdminDispatch, slug: &str) -> Result<String, AppError> {
    Ok(read(dispatch, slug)
        .await?
        .get("body_markdown")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned())
}

/// The words a reader reads, counted as the post's own page counts them.
fn prose_words(markdown: &str) -> usize {
    outline(
        &MarkdownRenderer::new()
            .render(markdown, &NoLinkTargets)
            .html,
    )
    .words
}

/// Why an answer cannot go into a draft as it is.
#[derive(Debug)]
struct Refusal {
    why: String,
    /// The section without the blocks that cannot be drawn, when nothing else is wrong with it.
    without_its_figures: Option<String>,
}

impl From<&str> for Refusal {
    fn from(why: &str) -> Self {
        Self {
            why: why.to_owned(),
            without_its_figures: None,
        }
    }
}

/// A model's answer as a section that can go into a draft, or why it cannot.
fn judged(heading: &str, answer: &str) -> Result<String, Refusal> {
    let mut text = answer.trim();
    // Some models wrap the whole answer in a Markdown fence.
    if let Some(inner) = text
        .strip_prefix("```markdown")
        .or_else(|| text.strip_prefix("```md"))
        .and_then(|rest| rest.strip_suffix("```"))
    {
        text = inner.trim();
    }
    let body = match text.split_once('\n') {
        Some((first, rest)) if first.starts_with('#') => rest.trim(),
        _ => text,
    };
    if prose_words(body) < MIN_WORDS {
        return Err("it is too short to be a section.".into());
    }
    let fences = body
        .lines()
        .filter(|line| line.trim_start().starts_with("```"))
        .count();
    if fences % 2 != 0 {
        return Err("a code block is not closed; the answer may have been cut off.".into());
    }
    // The heading is the plan's, so a later run can tell the section is there.
    let text = writing::mended(&format!("## {heading}\n\n{body}"));
    if text.chars().count() > docs_pack::MAX_APPEND_CHARS {
        return Err("it is too long for one section; say it in less.".into());
    }
    let problems = writing::problems(&text);
    match problems.is_empty() {
        true => Ok(text),
        false => Err(Refusal {
            why: problems.join(" "),
            without_its_figures: writing::without_broken_blocks(&text),
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORDS: &str = "A write ahead log records every change before the page it changes, so a crash in the middle of a write can be \
repaired by replaying the log from the last checkpoint, which is what makes a commit durable without flushing every page.";

    #[test]
    fn a_section_takes_the_plans_heading_whatever_the_model_called_it() {
        let text =
            judged("The log", &format!("```markdown\n# A log\n\n{WORDS}\n```")).expect("fine");
        assert_eq!(text, format!("## The log\n\n{WORDS}"));
        assert_eq!(judged("The log", WORDS).expect("fine"), text);
    }

    #[test]
    fn a_section_that_would_break_the_draft_is_sent_back_with_why() {
        assert!(judged("The log", "Too short.").is_err());
        let script = format!("{WORDS}\n\n<script>steal()</script>");
        assert!(
            judged("The log", &script)
                .expect_err("refused")
                .why
                .contains("script")
        );
        let unknown = format!("{WORDS}\n\n:::quiz\nWhy?\n:::");
        assert!(
            judged("The log", &unknown)
                .expect_err("refused")
                .why
                .contains("quiz")
        );
    }

    #[test]
    fn prose_is_counted_without_figures_and_code() {
        let text = "Two words\n\n:::diagram\n<svg viewBox=\"0 0 1 1\"></svg>\n:::\n\n:::flow\napi: The API\nqueue: Job queue\napi -> queue: push\n:::\n\n```rust\nfn main() {}\n```";
        assert_eq!(prose_words(text), 2);
    }

    #[test]
    fn each_wait_is_longer_than_the_last_up_to_an_hour() {
        assert_eq!(wait_after(0), Duration::from_secs(120));
        assert_eq!(wait_after(1), Duration::from_secs(240));
        assert_eq!(wait_after(9), Duration::from_secs(3600));
        assert_eq!(wait_after(i32::MAX), Duration::from_secs(3600));
    }
}
