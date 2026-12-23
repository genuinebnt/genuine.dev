//! The writing checker in a process of its own (ADR 2026-12-22-grammar-in-a-process).
//!
//! Harper's dictionary takes about 100 MB and, once read, stays for as long as the process does. The API is held to 256 MB
//! and must also carry the pages and the assistant's runs, so the dictionary lives in a second copy of this program that
//! starts with the first check and ends when nobody has asked for a while. If memory runs out all the same, the system ends
//! that copy first: the next check starts another.
//!
//! The two talk over the copy's own input and output, one JSON line each way.

use std::collections::{BTreeMap, BTreeSet};
use std::io::{BufRead, Write};
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::Mutex;
use tokio::task::AbortHandle;

use super::grammar::{CheckProfile, GrammarIssue, HarperChecker, knows_word, rule_descriptions};
use crate::cpu;
use crate::error::AppError;
use crate::heap;

/// What the program is started with to be the checker and nothing else.
pub const ARGUMENT: &str = "grammar-worker";

/// How long the checker stays after its last answer: longer than a pause between two paragraphs, shorter than a coffee.
const IDLE: Duration = Duration::from_secs(120);
/// Starting, reading the dictionary and checking the longest passage takes a second or two; past this it is stuck.
const LONGEST: Duration = Duration::from_secs(20);

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Ask {
    Prose {
        text: String,
        profile: CheckProfile,
    },
    Markdown {
        text: String,
        profile: CheckProfile,
    },
    /// Which of these the English dictionary has.
    Words(BTreeSet<String>),
    Rules,
}

impl Ask {
    fn answered(self) -> serde_json::Result<String> {
        match self {
            Self::Prose { text, profile } => {
                serde_json::to_string(&HarperChecker::check_with(&text, &profile))
            }
            Self::Markdown { text, profile } => {
                serde_json::to_string(&HarperChecker::check_markdown(&text, &profile))
            }
            Self::Words(mut words) => {
                words.retain(|word| knows_word(word));
                serde_json::to_string(&words)
            }
            Self::Rules => serde_json::to_string(&rule_descriptions()),
        }
    }
}

/// The checker's side: answers what it is asked until whoever started it goes away.
pub fn serve() -> std::io::Result<()> {
    // When the container is out of memory, this process goes rather than the site. Elsewhere there is no such file.
    let _ = std::fs::write("/proc/self/oom_score_adj", "1000");
    let mut answers = std::io::stdout().lock();
    for question in std::io::stdin().lock().lines() {
        let ask: Ask = serde_json::from_str(&question?)?;
        writeln!(answers, "{}", ask.answered()?)?;
        answers.flush()?;
        // Reading the dictionary leaves 30 MB behind that is free but still held.
        heap::trim();
    }
    Ok(())
}

/// A running checker.
struct Running {
    child: Child,
    questions: ChildStdin,
    answers: BufReader<ChildStdout>,
    /// Ends it when it has been quiet for long enough.
    ending: Option<AbortHandle>,
}

impl Running {
    fn start(program: &PathBuf) -> std::io::Result<Self> {
        let mut child = Command::new(program)
            .arg(ARGUMENT)
            // It needs none of the server's settings, and those hold its secrets.
            .env_clear()
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .kill_on_drop(true)
            .spawn()?;
        let missing = || std::io::Error::other("the checker started without its pipes");
        Ok(Self {
            questions: child.stdin.take().ok_or_else(missing)?,
            answers: BufReader::new(child.stdout.take().ok_or_else(missing)?),
            child,
            ending: None,
        })
    }

    async fn answer(&mut self, question: &str) -> std::io::Result<String> {
        self.questions.write_all(question.as_bytes()).await?;
        self.questions.write_all(b"\n").await?;
        let mut line = String::new();
        if self.answers.read_line(&mut line).await? == 0 {
            return Err(std::io::ErrorKind::UnexpectedEof.into());
        }
        Ok(line)
    }
}

/// Starts the checker when it is needed, asks it one thing at a time, and lets it go when it is not.
#[derive(Clone)]
pub struct GrammarWorker {
    program: PathBuf,
    idle: Duration,
    running: Arc<Mutex<Option<Running>>>,
}

impl GrammarWorker {
    /// `program` is this program: the checker is another copy of it.
    pub fn new(program: PathBuf, idle: Duration) -> Self {
        Self {
            program,
            idle,
            running: Arc::default(),
        }
    }

    pub async fn check_prose(
        &self,
        text: String,
        profile: CheckProfile,
    ) -> Result<Vec<GrammarIssue>, AppError> {
        self.ask(Ask::Prose { text, profile }).await
    }

    /// The process that holds the dictionary, while there is one.
    pub async fn process_id(&self) -> Option<u32> {
        self.running.lock().await.as_ref()?.child.id()
    }

    async fn ask<T: DeserializeOwned>(&self, ask: Ask) -> Result<T, AppError> {
        let question = serde_json::to_string(&ask).map_err(broken_off)?;
        let worker = self.clone();
        // On a task of its own: a browser that stops waiting must not leave half an answer in the pipe.
        let answer = tokio::spawn(async move { worker.exchange(&question).await })
            .await
            .map_err(broken_off)?
            .map_err(broken_off)?;
        serde_json::from_str(&answer).map_err(broken_off)
    }

    async fn exchange(&self, question: &str) -> std::io::Result<String> {
        let mut running = self.running.lock().await;
        // One that was waiting may have been ended by the system in the meantime; a new one is then asked the same.
        if let Some(waiting) = running.take()
            && let Ok(answer) = self.asked(&mut running, waiting, question).await
        {
            return Ok(answer);
        }
        let started = Running::start(&self.program)?;
        self.asked(&mut running, started, question).await
    }

    /// Keeps `checker` for the next question when it answers this one; one that does not is ended.
    async fn asked(
        &self,
        running: &mut Option<Running>,
        mut checker: Running,
        question: &str,
    ) -> std::io::Result<String> {
        if let Some(ending) = checker.ending.take() {
            ending.abort();
        }
        let answer = tokio::time::timeout(LONGEST, checker.answer(question)).await??;
        checker.ending = Some(self.end_when_quiet());
        *running = Some(checker);
        Ok(answer)
    }

    fn end_when_quiet(&self) -> AbortHandle {
        let (running, idle) = (self.running.clone(), self.idle);
        tokio::spawn(async move {
            tokio::time::sleep(idle).await;
            running.lock().await.take();
        })
        .abort_handle()
    }
}

fn broken_off(error: impl std::fmt::Display) -> AppError {
    tracing::warn!(%error, "the writing checker did not answer");
    AppError::Busy("the writing check broke off; try again".to_owned())
}

/// The server's checker. The process has one, because the point is to hold the dictionary once.
static CHECKER: OnceLock<GrammarWorker> = OnceLock::new();

/// Checks run in a second copy of `program` from now on. Without this they run in this process, which suits a test or a
/// command that ends anyway.
pub fn use_program(program: PathBuf) {
    let _ = CHECKER.set(GrammarWorker::new(program, IDLE));
}

async fn ask<T: DeserializeOwned>(ask: Ask) -> Result<T, AppError> {
    match CHECKER.get() {
        Some(checker) => checker.ask(ask).await,
        None => {
            let answer = cpu::run(move || ask.answered())
                .await?
                .map_err(broken_off)?;
            serde_json::from_str(&answer).map_err(broken_off)
        }
    }
}

/// Checks text the editor sends, see [`HarperChecker::check_with`].
pub async fn check_prose(
    text: String,
    profile: CheckProfile,
) -> Result<Vec<GrammarIssue>, AppError> {
    ask(Ask::Prose { text, profile }).await
}

/// Checks a passage of a draft as it is written, see [`HarperChecker::check_markdown`].
pub async fn check_markdown(
    text: String,
    profile: CheckProfile,
) -> Result<Vec<GrammarIssue>, AppError> {
    ask(Ask::Markdown { text, profile }).await
}

/// Those of `words` that the English dictionary has.
pub async fn known_words(words: BTreeSet<String>) -> Result<BTreeSet<String>, AppError> {
    ask(Ask::Words(words)).await
}

/// Every rule the checker has, name to description.
pub async fn rules() -> Result<BTreeMap<String, String>, AppError> {
    ask(Ask::Rules).await
}
