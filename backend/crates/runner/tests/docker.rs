//! Runs real containers, so it needs a Docker daemon and the python and bash images:
//! `cargo test -p genuine-runner -- --ignored`. CI does; a laptop without Docker skips them.

use runner::execute::{DockerSandbox, Executor};
use runner::sandbox::Limits;
use runner::{Language, Project, ProjectFile, RunEvent, RunRequest, Task};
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
    run_request(RunRequest {
        language,
        code: code.to_owned(),
        project: None,
        task: Task::Run,
    })
    .await
}

async fn run_project(language: Language, entry: &str, files: &[(&str, &str)]) -> Outcome {
    run_request(RunRequest {
        language,
        code: String::new(),
        project: Some(Project {
            entry: entry.to_owned(),
            files: files
                .iter()
                .map(|(path, content)| ProjectFile {
                    path: (*path).to_owned(),
                    content: (*content).to_owned(),
                })
                .collect(),
        }),
        task: Task::Run,
    })
    .await
}

async fn run_request(request: RunRequest) -> Outcome {
    let (events, mut received) = mpsc::channel(64);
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

#[tokio::test]
#[ignore = "needs Docker"]
async fn runs_a_project_whose_entry_imports_a_sibling_file_in_a_folder() {
    let outcome = run_project(
        Language::Python,
        "app/main.py",
        &[
            (
                "app/main.py",
                "from helper import greet\nprint(greet('project'))\n",
            ),
            (
                "app/helper.py",
                "def greet(name):\n    return 'hello ' + name\n",
            ),
        ],
    )
    .await;
    assert_eq!(outcome.failure, None);
    assert_eq!(outcome.stdout.trim(), "hello project");
    assert_eq!(outcome.exit_code, Some(0));
}

#[tokio::test]
#[ignore = "needs Docker"]
async fn a_project_cannot_write_outside_the_tmpfs_or_reach_the_network() {
    let outcome = run_project(
        Language::Python,
        "main.py",
        &[(
            "main.py",
            "import socket\ntry:\n    socket.create_connection(('1.1.1.1', 53), timeout=2)\n    print('online')\nexcept OSError:\n    print('offline')\ntry:\n    open('/etc/x', 'w')\n    print('wrote')\nexcept OSError:\n    print('read-only')\n",
        )],
    )
    .await;
    assert_eq!(
        outcome.stdout.split_whitespace().collect::<Vec<_>>(),
        ["offline", "read-only"]
    );
}
