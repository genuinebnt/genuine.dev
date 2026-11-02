//! Runs real containers, so it needs a Docker daemon and the python and bash images:
//! `cargo test -p genuine-runner -- --ignored`. CI does; a laptop without Docker skips them.

use runner::execute::{DockerSandbox, Executor};
use runner::sandbox::Limits;
use runner::{Language, RunEvent, RunRequest};
use tokio::sync::mpsc;

struct Outcome {
    stdout: String,
    stderr: String,
    exit_code: Option<i32>,
    timed_out: bool,
    output_truncated: bool,
    failure: Option<String>,
}

async fn run(language: Language, code: &str) -> Outcome {
    let (events, mut received) = mpsc::channel(64);
    let request = RunRequest {
        language,
        code: code.to_owned(),
    };
    let sandbox = DockerSandbox::new(Limits::default());
    let running = tokio::spawn(async move { sandbox.run(request, events).await });

    let mut outcome = Outcome {
        stdout: String::new(),
        stderr: String::new(),
        exit_code: None,
        timed_out: false,
        output_truncated: false,
        failure: None,
    };
    while let Some(event) = received.recv().await {
        match event {
            RunEvent::Stdout { text } => outcome.stdout.push_str(&text),
            RunEvent::Stderr { text } => outcome.stderr.push_str(&text),
            RunEvent::Finished {
                exit_code,
                timed_out,
                output_truncated,
                ..
            } => {
                outcome.exit_code = exit_code;
                outcome.timed_out = timed_out;
                outcome.output_truncated = output_truncated;
            }
            RunEvent::Failed { message } => outcome.failure = Some(message),
        }
    }
    running.await.expect("runner task");
    outcome
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn runs_a_program_and_reports_its_output_and_exit_code() {
    let outcome = run(
        Language::Python,
        "import sys\nprint('hi')\nprint('oops', file=sys.stderr)\nsys.exit(3)",
    )
    .await;
    assert_eq!(outcome.failure, None);
    assert_eq!(outcome.stdout, "hi\n");
    assert_eq!(outcome.stderr, "oops\n");
    assert_eq!(outcome.exit_code, Some(3));
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn code_has_no_network() {
    let code = "import socket\ntry:\n    socket.create_connection(('1.1.1.1', 53), timeout=3)\n    print('connected')\nexcept OSError:\n    print('blocked')";
    assert_eq!(run(Language::Python, code).await.stdout, "blocked\n");
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn the_root_filesystem_is_read_only_but_tmp_is_writable() {
    let outcome = run(
        Language::Shell,
        "touch /etc/x 2>/dev/null && echo root-writable; touch /tmp/x && echo tmp-writable",
    )
    .await;
    assert_eq!(outcome.stdout, "tmp-writable\n");
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn runs_as_an_unprivileged_user() {
    assert_eq!(run(Language::Shell, "id -u").await.stdout, "65534\n");
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn a_program_that_never_ends_is_killed_at_the_time_limit() {
    let outcome = run(Language::Python, "while True:\n    pass").await;
    assert!(outcome.timed_out);
    assert_eq!(outcome.exit_code, None);
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn endless_output_is_cut_at_the_cap_and_the_program_is_killed() {
    let outcome = run(Language::Python, "while True:\n    print('x' * 1000)").await;
    assert!(outcome.output_truncated);
    assert!(outcome.stdout.len() <= Limits::default().max_output_bytes);
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn a_program_over_its_memory_limit_is_killed() {
    let outcome = run(
        Language::Python,
        "blob = b'x' * (600 * 1024 * 1024)\nprint('allocated')",
    )
    .await;
    assert_eq!(outcome.exit_code, Some(137));
}
