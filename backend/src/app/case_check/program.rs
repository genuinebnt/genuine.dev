//! The program that puts one case to a block of code, and what its run says about the code.
//!
//! The block goes in exactly as the post has it. Around it go what the case needs (missing types, the input) and one line
//! that prints what came back, so an answer is always the code's own and never the model's.

use runner::Language;
use serde::{Deserialize, Serialize};

use crate::app::ports::RunReport;

/// Printed right before the code under test is called: a run without it never got that far.
const CALLED: &str = "@@called@@";
/// Printed in front of what came back.
const RETURNED: &str = "@@returned@@";
/// Longer answers are cut in the list; the case is about what kind of thing comes back.
const MAX_SAID_CHARS: usize = 180;

/// What a case adds to the block, as the model writes it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Trial {
    /// Types and imports the block uses and does not declare.
    #[serde(default)]
    pub setup: String,
    /// Statements that make the input.
    #[serde(default)]
    pub arrange: String,
    /// The expression that calls the block's code.
    pub call: String,
    /// How to say what came back, with `{}` for the value; the server prints the value itself.
    #[serde(default)]
    pub says: Option<String>,
}

/// What one case did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Outcome {
    /// It came back with something.
    Returned,
    /// It stopped with an error of its own making, which is an answer too.
    Refused,
    /// It crashed, never finished, or was stopped by the sandbox.
    Broke,
    /// Nothing was learnt about the code.
    NotRun,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tried {
    pub outcome: Outcome,
    /// The result in a sentence: "Panics: range end index 10 out of range for slice of length 3".
    pub says: String,
    /// What the compiler or interpreter said when the case itself could not be set up, for the model to put right.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub setup_error: Option<String>,
}

impl Tried {
    pub fn not_run(why: &str) -> Self {
        let why = why.trim().trim_end_matches('.');
        Self {
            outcome: Outcome::NotRun,
            says: format!("Not run. {why}."),
            setup_error: None,
        }
    }
}

/// Whether a case can be put to code in this language: the ones whose code needs no file layout of its own.
pub fn takes_cases(language: Language) -> bool {
    matches!(
        language,
        Language::Rust | Language::Python | Language::JavaScript
    )
}

/// The whole program for one case. In Rust the block goes inside `main`, where its own `main` and imports do no harm.
pub fn program(language: Language, code: &str, trial: &Trial) -> String {
    let Trial { setup, arrange, .. } = trial;
    let call = trial.call.trim().trim_end_matches(';');
    match language {
        Language::Rust => format!(
            "#![allow(warnings)]\n{setup}\nfn main() {{\n{code}\n{arrange}\n\
             println!(\"{CALLED}\");\nprintln!(\"{RETURNED}{{:?}}\", {call});\n}}\n"
        ),
        // Under another name, so the block's own `if __name__ == "__main__":` stays out of the way.
        Language::Python => format!(
            "{setup}\n__name__ = \"case\"\n{code}\n{arrange}\n\
             print(\"{CALLED}\")\nprint(\"{RETURNED}\" + repr({call}))\n"
        ),
        // A timer the block left running would keep the program going long after its value is known.
        _ => format!(
            "import {{ inspect as inspectReturned }} from \"node:util\";\n{setup}\n{code}\n{arrange}\n\
             console.log(\"{CALLED}\");\n\
             console.log(\"{RETURNED}\" + inspectReturned(await ({call}), {{ breakLength: Infinity }}));\nprocess.exit(0);\n"
        ),
    }
}

/// Reads what the run of [`program`] says about the code.
pub fn read(language: Language, program: &str, trial: &Trial, report: &RunReport) -> Tried {
    if !report.stdout.contains(CALLED) {
        return Tried {
            setup_error: Some(report.stderr.trim().to_owned()),
            ..Tried::not_run(if report.timed_out {
                "Setting this case up took too long"
            } else {
                "This case could not be set up around your code"
            })
        };
    }
    let tried = |outcome, says: String| Tried {
        outcome,
        says,
        setup_error: None,
    };
    if report.timed_out {
        return tried(
            Outcome::Broke,
            format!(
                "Does not finish. The sandbox stopped it after {} seconds.",
                report.duration_ms.div_ceil(1000)
            ),
        );
    }
    if report.output_truncated {
        return tried(
            Outcome::Broke,
            "Prints without end, so the sandbox stopped it.".to_owned(),
        );
    }
    let returned = report
        .stdout
        .rsplit_once(RETURNED)
        .map(|(_, value)| value.lines().next().unwrap_or_default());
    if let (Some(value), Some(0)) = (returned, report.exit_code) {
        return tried(Outcome::Returned, said(value, trial.says.as_deref()));
    }
    let failure = match language {
        Language::Rust => rust_failure(program, &report.stderr),
        Language::Python => python_failure(&report.stderr),
        _ => javascript_failure(&report.stderr),
    };
    match failure {
        Some(Failure {
            word,
            message,
            is_own,
        }) => {
            let message = cut(&message);
            if is_own {
                tried(Outcome::Refused, format!("Refuses it: {message}"))
            } else {
                tried(Outcome::Broke, format!("{word} {message}"))
            }
        }
        None if report.stderr.contains("overflowed its stack") => {
            tried(Outcome::Broke, "Overflows the stack.".to_owned())
        }
        None => tried(
            Outcome::Broke,
            match report.exit_code {
                Some(137) => "Is killed, most likely for using too much memory.".to_owned(),
                Some(code) => format!("Stops with exit code {code}."),
                None => "Is killed before it comes back.".to_owned(),
            },
        ),
    }
}

/// How many words beside a count may say what was counted, "Returns" among them.
const WORDS_BESIDE_A_COUNT: usize = 5;

/// Whether a sentence only says what was counted. The model writes it before the code has run, so one that says more is a guess:
/// "Loops forever with {}" once stood on the card of a case that had returned. Any other value speaks for itself.
fn names_a_count(says: &str, value: &str) -> bool {
    value.parse::<u64>().is_ok()
        && says.starts_with("Returns ")
        && says.contains("{}")
        && !says.contains(',')
        && says.replacen("{}", "", 1).split_whitespace().count() <= WORDS_BESIDE_A_COUNT
}

/// "Returns all 3" for the value the program printed.
fn said(value: &str, says: Option<&str>) -> String {
    let shown = match value.trim() {
        "[]" => "an empty list",
        "\"\"" | "''" => "an empty text",
        value => value,
    };
    // In Rust a model often writes the placeholder the way the program prints it.
    let sentence = says
        .map(|says| says.trim().replace("{:?}", "{}"))
        .filter(|says| names_a_count(says, shown))
        .map_or_else(
            || format!("Returns {shown}"),
            |says| says.replacen("{}", shown, 1),
        );
    cut(&sentence)
}

fn cut(text: &str) -> String {
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    match line.char_indices().nth(MAX_SAID_CHARS) {
        Some((at, _)) => format!("{}…", line[..at].trim_end()),
        None => line,
    }
}

struct Failure {
    word: &'static str,
    message: String,
    /// Raised by a line that says so: a check doing its work, not a crash.
    is_own: bool,
}

/// `thread 'main' panicked at /tmp/main.rs:5:10:`, then the message up to the note about backtraces.
fn rust_failure(program: &str, stderr: &str) -> Option<Failure> {
    let (place, after) = stderr.split_once("panicked at ")?.1.split_once('\n')?;
    let message: Vec<&str> = after
        .lines()
        .take_while(|line| !line.starts_with("note: ") && !line.starts_with("stack backtrace:"))
        .collect();
    // `file:line:column:`, read from its end as a path may hold a colon.
    let source = place
        .trim_end_matches(':')
        .rsplit(':')
        .nth(1)
        .and_then(|number| number.parse::<usize>().ok())
        .and_then(|number| program.lines().nth(number.checked_sub(1)?))
        .unwrap_or_default();
    Some(Failure {
        word: "Panics:",
        message: message.join("\n").trim().to_owned(),
        is_own: source.contains("panic!(") || source.contains("assert"),
    })
}

/// The last line of a traceback names the error; the line above it is the source line that raised it.
fn python_failure(stderr: &str) -> Option<Failure> {
    let lines: Vec<&str> = stderr
        .lines()
        .filter(|line| !line.trim().is_empty())
        .collect();
    let at = lines.iter().rposition(|line| !line.starts_with(' '))?;
    let raised_by = lines[..at]
        .iter()
        .rev()
        .map(|line| line.trim())
        .find(|line| !line.chars().all(|c| "^~ ".contains(c)))
        .unwrap_or_default();
    Some(Failure {
        word: "Raises",
        message: lines[at].trim().to_owned(),
        is_own: raised_by.starts_with("raise ") || raised_by.starts_with("assert "),
    })
}

/// Node prints the source line, a caret under it, a blank line and then the error with its stack.
fn javascript_failure(stderr: &str) -> Option<Failure> {
    let lines: Vec<&str> = stderr.lines().collect();
    let caret = lines
        .iter()
        .position(|line| line.trim_start().starts_with('^'))?;
    let message = lines[caret + 1..]
        .iter()
        .map(|line| line.trim())
        .find(|line| !line.is_empty())?;
    let source = caret.checked_sub(1).map_or("", |at| lines[at].trim_start());
    Some(Failure {
        word: "Throws",
        message: message.trim_start_matches("Uncaught ").to_owned(),
        is_own: source.contains("throw "),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const NEXT_BATCH: &str =
        "fn next_batch(jobs: &[Job], size: usize) -> &[Job] {\n    &jobs[..size]\n}";

    fn trial(arrange: &str, call: &str) -> Trial {
        Trial {
            arrange: arrange.to_owned(),
            call: call.to_owned(),
            ..Trial::default()
        }
    }

    fn report(stdout: &str, stderr: &str, exit_code: i32) -> RunReport {
        RunReport {
            stdout: stdout.to_owned(),
            stderr: stderr.to_owned(),
            exit_code: Some(exit_code),
            timed_out: false,
            output_truncated: false,
            duration_ms: 420,
        }
    }

    #[test]
    fn a_panic_is_told_in_the_words_of_the_run() {
        let case = trial("let jobs = [Job; 3];", "next_batch(&jobs, 10).len()");
        let program = program(Language::Rust, NEXT_BATCH, &case);
        let tried = read(
            Language::Rust,
            &program,
            &case,
            &report(
                "@@called@@\n",
                "\nthread 'main' (17) panicked at /tmp/main.rs:5:10:\nrange end index 10 out of range for slice of length 3\nnote: run with `RUST_BACKTRACE=1` environment variable to display a backtrace\n",
                101,
            ),
        );
        assert_eq!(tried.outcome, Outcome::Broke);
        assert_eq!(
            tried.says,
            "Panics: range end index 10 out of range for slice of length 3"
        );
    }

    #[test]
    fn what_came_back_is_the_printed_value_and_not_the_models_word_for_it() {
        let mut case = trial("", "next_batch(&jobs, 3).len()");
        case.says = Some("Returns all {}".to_owned());
        let of = |case: &Trial, value: &str| {
            read(
                Language::Rust,
                "",
                case,
                &report(&format!("noise\n@@called@@\n@@returned@@{value}\n"), "", 0),
            )
            .says
        };
        assert_eq!(of(&case, "3"), "Returns all 3");
        case.says = Some("Returns {:?} jobs".to_owned());
        assert_eq!(of(&case, "3"), "Returns 3 jobs");
        assert_eq!(of(&case, "[1, 2]"), "Returns [1, 2]");
        for guess in [
            "Returns everything",
            "Loops forever with {}",
            "Returns {} batches, the last one empty",
            "Returns {} because the hand goes round twice",
        ] {
            case.says = Some(guess.to_owned());
            assert_eq!(of(&case, "3"), "Returns 3", "{guess}");
        }
        assert_eq!(of(&case, "[]"), "Returns an empty list");
    }

    #[test]
    fn a_case_that_never_reached_the_code_says_nothing_about_it() {
        let case = trial("", "missing()");
        let tried = read(
            Language::Rust,
            "",
            &case,
            &report("", "error[E0425]: cannot find function `missing`", 1),
        );
        assert_eq!(tried.outcome, Outcome::NotRun);
        assert!(tried.setup_error.is_some_and(|said| said.contains("E0425")));
    }

    #[test]
    fn an_error_the_code_raises_itself_is_a_refusal_and_not_a_break() {
        let case = trial("", "f(0)");
        let python = |stderr: &str| {
            read(
                Language::Python,
                "",
                &case,
                &report("@@called@@\n", stderr, 1),
            )
        };
        let own = python(
            "Traceback (most recent call last):\n  File \"/tmp/main.py\", line 9, in <module>\n    print(repr(f(0)))\n               ~^^^\n  File \"/tmp/main.py\", line 4, in f\n    raise ValueError(\"size must be positive\")\nValueError: size must be positive\n",
        );
        assert_eq!(
            (own.outcome, own.says.as_str()),
            (
                Outcome::Refused,
                "Refuses it: ValueError: size must be positive"
            )
        );
        let crash = python(
            "Traceback (most recent call last):\n  File \"/tmp/main.py\", line 4, in f\n    return 1 / n\n           ~~^~~\nZeroDivisionError: division by zero\n",
        );
        assert_eq!(
            (crash.outcome, crash.says.as_str()),
            (Outcome::Broke, "Raises ZeroDivisionError: division by zero")
        );
        let node = read(
            Language::JavaScript,
            "",
            &case,
            &report(
                "@@called@@\n",
                "file:///tmp/main.mjs:3\n  if (!n) throw new RangeError(\"n\");\n                ^\n\nRangeError: n\n    at f (file:///tmp/main.mjs:3:17)\n\nNode.js v22.24.0\n",
                1,
            ),
        );
        assert_eq!(node.outcome, Outcome::Refused);
    }

    #[test]
    fn code_that_never_ends_is_broken_and_says_after_how_long() {
        let case = trial("", "spin()");
        let stopped = RunReport {
            timed_out: true,
            exit_code: None,
            duration_ms: 10_000,
            ..report("@@called@@\n", "", 0)
        };
        assert_eq!(
            read(Language::Python, "", &case, &stopped).says,
            "Does not finish. The sandbox stopped it after 10 seconds."
        );
    }
}
