//! Cases a block of code may not handle, each one tried in the sandbox (docs/AGENT-PLAN.md §34 W18, board
//! `redesign/DrawingAndMedia.html` section 4).
//!
//! A model names the cases and writes the input for each; it never says what happens. The server builds the program round
//! the block as it is ([`program`]), runs it and words the result from the run. A fix is a new version of the block that
//! was run on every case that broke before it is shown.

pub mod program;

use std::time::Duration;

use runner::{Language, RunRequest, Task};
use serde::{Deserialize, Serialize};

use crate::app::code_check::{
    Attempt, FixError, FixRound, FixState, MAX_FIX_ROUNDS, NextRound, next_round, run_patiently,
    usable_candidate,
};
use crate::app::ports::{AiMessage, AiRequest, CodeRunError, CodeRunner, Role, TextModel};
use program::{Outcome, Trial, Tried};

/// Enough to cover what usually goes wrong, few enough to read and to run while someone waits.
const MAX_CASES: usize = 6;
const CASES_MAX_TOKENS: u32 = 2_500;
const FIX_MAX_TOKENS: u32 = 2_500;
/// What of a compiler's answer the model is shown when a case has to be written again.
const SETUP_ERROR_CHARS: usize = 700;

/// One case: what it is, and either how to try it or why it cannot be tried.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Case {
    pub name: String,
    /// The input in a few words, for under the name.
    #[serde(default)]
    pub input: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trial: Option<Trial>,
    /// Why the sandbox cannot try it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cannot: Option<String>,
}

/// The block the cases are about.
#[derive(Debug, Clone, Deserialize)]
pub struct Subject {
    pub language: String,
    pub code: String,
    /// Other code of the post in the same language, where the types this block uses may be declared.
    #[serde(default)]
    pub elsewhere: String,
}

/// A case whose program did not build, with what the compiler said.
#[derive(Debug, Clone, Deserialize)]
pub struct Unbuilt {
    pub case: Case,
    pub error: String,
}

/// A case that broke the block, with what happened.
#[derive(Debug, Clone, Deserialize)]
pub struct Broken {
    pub case: Case,
    pub says: String,
}

#[derive(Debug, thiserror::Error)]
pub enum CasesError {
    #[error("{0}")]
    NotOffered(String),
    #[error("The assistant could not be asked: {0}")]
    ModelFailed(String),
    #[error("The AI's answer could not be read. Try again.")]
    Unreadable,
}

/// The language of the block, when cases can be put to it.
pub fn language_of(subject: &Subject) -> Result<Language, CasesError> {
    Language::from_fence_token(&subject.language)
        .filter(|language| program::takes_cases(*language))
        .ok_or_else(|| {
            CasesError::NotOffered(
                "Cases can be tried on Rust, Python and JavaScript code.".to_owned(),
            )
        })
}

const CASES_SYSTEM: &str = r##"You find the inputs that a block of code from a technical blog post may not handle. Each one is RUN in a sandbox, so you write the input and the call; you never say what happens. Name 3 to 5 cases that differ in kind: nothing at all, one more than there is, zero, a negative or very large number, repeated values, text that is not ASCII, exactly at a limit, two at once. Put the ones most likely to break it first. Leave out what the types already rule out, and what the code itself already refuses.
Answer with ONLY a JSON array of objects like this one:
[{"name": "More asked for than there are", "input": "3 jobs, size 10", "setup": "#[derive(Debug, Clone)]\nstruct Job;", "arrange": "let jobs = vec![Job; 3];", "call": "next_batch(&jobs, 10).len()", "says": "Returns {} jobs"}]
"name": the case in plain words, at most 6 words.
"input": the input in at most 6 words.
"setup": only imports and types the block uses and does not declare, as small as they can be; in Rust derive Debug and Clone. "" when nothing is missing.
"arrange": the statements that make the input; "" when the call holds it.
"call": ONE expression that calls the block's own code. The sandbox prints its value by itself, so never turn it into text or print it; end it in something short that shows the result, such as .len() for a long list.
"says": only when the value is a count, "Returns {}" and what was counted, as above; "" for every other value.
When the sandbox lacks what a case needs, give "name", "input" and "cannot" alone: "cannot" is one sentence on what is missing. When the block itself needs a database, a network or a package, answer with one such object.
The program is your setup, the block exactly as it is, your arrange, then your call. Never repeat or change the block. The sandbox has the language's standard library and no network, database, files or packages."##;

/// A case as the model writes it: every part side by side, because a model asked for one object inside another leaves the
/// inner one out.
#[derive(Serialize, Deserialize)]
struct Written {
    name: String,
    #[serde(default)]
    input: String,
    #[serde(flatten)]
    trial: Option<Trial>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    cannot: Option<String>,
}

impl From<&Case> for Written {
    fn from(case: &Case) -> Self {
        Self {
            name: case.name.clone(),
            input: case.input.clone(),
            trial: case.trial.clone(),
            cannot: case.cannot.clone(),
        }
    }
}

impl Written {
    /// The case, when it has a name and either a call or a reason.
    fn into_case(self) -> Option<Case> {
        let trial = self.trial.filter(|trial| !trial.call.trim().is_empty());
        let cannot = self
            .cannot
            .filter(|why| trial.is_none() && !why.trim().is_empty());
        let is_whole = !self.name.trim().is_empty() && (trial.is_some() || cannot.is_some());
        is_whole.then_some(Case {
            name: self.name,
            input: self.input,
            trial,
            cannot,
        })
    }
}

fn cases_prompt(subject: &Subject, unbuilt: &[Unbuilt]) -> String {
    let mut prompt = format!(
        "Language: {}\n\nThe block:\n```\n{}\n```\n",
        subject.language, subject.code
    );
    if !subject.elsewhere.trim().is_empty() {
        prompt.push_str(&format!(
            "\nOther code in the post. It is NOT part of the program; copy a type from it into setup when the block needs it:\n\
             ```\n{}\n```\n",
            subject.elsewhere
        ));
    }
    if unbuilt.is_empty() {
        return prompt;
    }
    prompt.push_str("\nThese cases did not build. Write the same cases again, in the same order and with the same names, so that they do:\n");
    for Unbuilt { case, error } in unbuilt {
        let written = serde_json::to_string(&Written::from(case)).unwrap_or_default();
        let error: String = error.chars().take(SETUP_ERROR_CHARS).collect();
        prompt.push_str(&format!("{written}\nThe error:\n{error}\n\n"));
    }
    prompt
}

/// Asks for the cases worth trying, or for the `unbuilt` ones again.
pub async fn find_cases<M: TextModel>(
    model: &M,
    subject: &Subject,
    unbuilt: &[Unbuilt],
) -> Result<Vec<Case>, CasesError> {
    language_of(subject)?;
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: CASES_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: cases_prompt(subject, unbuilt),
                },
            ],
            max_tokens: CASES_MAX_TOKENS,
        })
        .await
        .map_err(|error| CasesError::ModelFailed(error.to_string()))?;
    let cases = read_cases(&answer.text);
    if cases.is_empty() {
        return Err(CasesError::Unreadable);
    }
    Ok(cases)
}

/// The cases of the model's answer that can be shown.
fn read_cases(answer: &str) -> Vec<Case> {
    let items: Vec<serde_json::Value> = answer
        .find('[')
        .zip(answer.rfind(']'))
        .and_then(|(start, end)| answer.get(start..=end))
        .and_then(|array| serde_json::from_str(array).ok())
        .unwrap_or_default();
    items
        .into_iter()
        .filter_map(|item| serde_json::from_value::<Written>(item).ok())
        .filter_map(Written::into_case)
        .take(MAX_CASES)
        .collect()
}

/// Puts one case to the code and says what it did.
pub async fn try_case<R: CodeRunner>(
    runner: &R,
    language: Language,
    code: &str,
    case: &Case,
    retry_step: Duration,
) -> Tried {
    let Some(trial) = &case.trial else {
        return Tried::not_run(
            case.cannot
                .as_deref()
                .unwrap_or("The sandbox cannot try it"),
        );
    };
    let program = program::program(language, code, trial);
    let request = RunRequest {
        language,
        code: program.clone(),
        project: None,
        task: Task::Run,
    };
    match run_patiently(runner, &request, retry_step).await {
        Ok(report) => program::read(language, &program, trial, &report),
        Err(CodeRunError::Busy) => Tried::not_run("The sandbox stayed busy"),
        Err(error) => Tried::not_run(&error.to_string()),
    }
}

const FIX_SYSTEM: &str = "You fix ONE block of code from a technical blog post so that the inputs listed no longer break it. \
    Change as little as possible: keep every name, every signature and what it does for the inputs that already work. Prefer an \
    answer that fits what the function returns (an empty list, what there is) over a new error. Only the language's standard \
    library is there. Reply with ONLY the complete corrected block inside one fenced code block, then nothing.";

fn fix_prompt(subject: &Subject, broken: &[Broken], attempts: &[Attempt]) -> String {
    let mut prompt = format!(
        "Language: {}\n\nThe block as written:\n```\n{}\n```\n\nWhat breaks it:\n",
        subject.language, subject.code
    );
    for Broken { case, says } in broken {
        let call = case.trial.as_ref().map_or("", |trial| trial.call.as_str());
        prompt.push_str(&format!(
            "- {} ({}), called as `{call}`: {says}\n",
            case.name, case.input
        ));
    }
    for (number, attempt) in attempts.iter().enumerate() {
        prompt.push_str(&format!(
            "\nEarlier attempt {} did not work:\n```\n{}\n```\nIt still broke:\n{}\n",
            number + 1,
            attempt.code,
            attempt.error
        ));
    }
    prompt
}

/// One round of fixing: a new version of the block, run on every case that broke. Nothing is applied; the owner takes the
/// difference in the editor.
pub async fn fix_round<R: CodeRunner, M: TextModel>(
    runner: &R,
    model: &M,
    subject: &Subject,
    broken: &[Broken],
    attempts: &[Attempt],
    retry_step: Duration,
) -> Result<FixRound, FixError> {
    let NextRound::Ask { round } = next_round(attempts) else {
        return Err(FixError::Exhausted);
    };
    let language = language_of(subject).map_err(|error| FixError::NotOffered(error.to_string()))?;
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: FIX_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: fix_prompt(subject, broken, attempts),
                },
            ],
            max_tokens: FIX_MAX_TOKENS,
        })
        .await
        .map_err(|error| FixError::ModelFailed(error.to_string()))?;
    let code = usable_candidate(&answer.text, &subject.code, attempts)?;
    let mut still = Vec::new();
    for Broken { case, .. } in broken {
        let tried = try_case(runner, language, &code, case, retry_step).await;
        match tried.outcome {
            Outcome::Returned | Outcome::Refused => {}
            Outcome::Broke => still.push(format!("{}: {}", case.name, tried.says)),
            // The case built round the old block, so a new block it does not build round is at fault itself.
            Outcome::NotRun => match tried.setup_error {
                Some(error) => still.push(format!("{}: {error}", case.name)),
                None => {
                    return Err(FixError::Sandbox(CodeRunError::Unavailable(tried.says)));
                }
            },
        }
    }
    let failure = (!still.is_empty()).then(|| still.join("\n"));
    Ok(FixRound {
        round,
        rounds_left: MAX_FIX_ROUNDS - round,
        state: if failure.is_none() {
            FixState::Passes
        } else {
            FixState::StillFailing
        },
        code,
        failure,
    })
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;
    use crate::app::ports::{AiUsage, ModelAnswer, RunReport};
    use crate::error::AppError;

    /// Runs nothing: a program breaks unless it holds `min(`.
    struct Fake;
    impl CodeRunner for Fake {
        async fn run(&self, request: &RunRequest) -> Result<RunReport, CodeRunError> {
            let holds = request.code.contains("min(");
            Ok(RunReport {
                stdout: if holds {
                    "@@called@@\n@@returned@@3\n".to_owned()
                } else {
                    "@@called@@\n".to_owned()
                },
                stderr: "panicked at /tmp/main.rs:1:1:\nout of range".to_owned(),
                exit_code: Some(if holds { 0 } else { 101 }),
                timed_out: false,
                output_truncated: false,
                duration_ms: 1,
            })
        }
    }

    struct Says(Mutex<Vec<String>>, &'static str);
    impl TextModel for Says {
        async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError> {
            let prompt = request.messages.last().map(|m| m.content.clone());
            self.0
                .lock()
                .expect("lock")
                .push(prompt.unwrap_or_default());
            Ok(ModelAnswer {
                text: self.1.to_owned(),
                usage: AiUsage::default(),
            })
        }
    }

    fn subject() -> Subject {
        Subject {
            language: "rust".to_owned(),
            code: "fn take(j: &[u8], n: usize) -> &[u8] { &j[..n] }".to_owned(),
            elsewhere: String::new(),
        }
    }

    #[test]
    fn a_case_needs_a_name_and_a_call_or_a_reason() {
        let cases = read_cases(
            r#"Here: [{"name":"None at all","input":"0 jobs","setup":"struct Job;","call":"take(&[], 1)"},
                {"name":"Two workers","cannot":"It needs a database."},
                {"name":"Empty","call":" "},
                {"call":"x"}]"#,
        );
        let names: Vec<_> = cases.iter().map(|case| case.name.as_str()).collect();
        assert_eq!(names, ["None at all", "Two workers"]);
        let setup = cases[0].trial.as_ref().map(|trial| trial.setup.as_str());
        assert_eq!(setup, Some("struct Job;"));
    }

    #[test]
    fn a_case_to_write_again_is_shown_in_the_form_it_is_asked_for() {
        let unbuilt = [Unbuilt {
            case: read_cases(r#"[{"name":"None at all","call":"take(&[], 1)"}]"#).remove(0),
            error: "cannot find type".to_owned(),
        }];
        let prompt = cases_prompt(&subject(), &unbuilt);
        let shown = prompt.lines().find(|line| line.starts_with('{'));
        assert_eq!(
            read_cases(&format!("[{}]", shown.expect("the case"))).len(),
            1
        );
    }

    #[tokio::test]
    async fn a_fix_is_run_on_what_broke_before_it_is_offered() {
        let broken = [Broken {
            case: Case {
                name: "Too many".to_owned(),
                input: "3, size 10".to_owned(),
                trial: Some(Trial {
                    call: "take(&[1, 2, 3], 10)".to_owned(),
                    ..Trial::default()
                }),
                cannot: None,
            },
            says: "Panics: out of range".to_owned(),
        }];
        let good = Says(
            Mutex::default(),
            "```rust\nfn take(j: &[u8], n: usize) -> &[u8] { &j[..n.min(j.len())] }\n```",
        );
        let round = fix_round(&Fake, &good, &subject(), &broken, &[], Duration::ZERO)
            .await
            .expect("a round");
        assert_eq!(round.state, FixState::Passes);

        let bad = Says(
            Mutex::default(),
            "```rust\nfn take(j: &[u8], n: usize) -> &[u8] { &j[0..n] }\n```",
        );
        let first = fix_round(&Fake, &bad, &subject(), &broken, &[], Duration::ZERO)
            .await
            .expect("a round");
        assert_eq!(first.state, FixState::StillFailing);
        assert_eq!(
            first.failure.as_deref(),
            Some("Too many: Panics: out of range")
        );
    }
}
