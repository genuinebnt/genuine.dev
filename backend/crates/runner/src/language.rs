//! The languages a reader can run, and how each one is compiled and started.

use crate::event::Task;
use crate::project::Project;
use serde::{Deserialize, Serialize};

/// A language the sandbox has an image for. Anything else is refused before a container starts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    Rust,
    Python,
    JavaScript,
    Go,
    Shell,
}

/// The image with clippy, rustfmt and Miri (`backend/Dockerfile.rust-tools`), which the image readers' code runs in has not
/// got. `RUNNER_IMAGE_RUST_TOOLS` names another one instead.
pub const RUST_TOOLS_IMAGE: &str = "ghcr.io/genuinebnt/genuine.dev-rust-tools:nightly-2026-12-23";
pub const RUST_TOOLS_IMAGE_ENV: &str = "RUNNER_IMAGE_RUST_TOOLS";

/// Miri has nothing to do for a snippet that neither runs nor tests anything; it is told apart from a finding by this status.
pub const NOTHING_TO_RUN: i32 = 4;

/// Builds the program with optimisations and times five runs of it, each with its output discarded and at most eight
/// seconds long, stopping early once fifteen seconds have gone: the language's wall budget is thirty, compile included.
/// One `BENCH <exit code> <nanoseconds>` line per run, and one `MACHINE` line, on stdout.
const BENCH_COMMAND: &str = "rustc --edition 2024 -C opt-level=3 -C debuginfo=0 -o /tmp/main /tmp/main.rs || exit 3; \
    echo \"MACHINE $(nproc) $(uname -m) $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2 | tr -s ' ')\"; \
    start=$(date +%s); n=0; \
    while [ $n -lt 5 ] && [ $(( $(date +%s) - start )) -lt 15 ]; do \
        began=$(date +%s%N); timeout 8 /tmp/main >/dev/null 2>&1; code=$?; ended=$(date +%s%N); \
        echo \"BENCH $code $((ended - began))\"; n=$((n + 1)); \
    done";

/// How one language runs inside its container.
pub struct LanguageSpec {
    /// Pinned in code so a deploy never silently changes what readers' code runs on; the
    /// environment variable lets the owner pin by digest without a release.
    pub default_image: &'static str,
    pub image_env: &'static str,
    /// The file the source is written to under the container's tmpfs.
    pub source_file: &'static str,
    /// Runs after the source is in place. `exec` so the program's exit status is the container's.
    pub command: &'static str,
    pub memory: &'static str,
    /// Wall-clock budget in seconds, compile step included.
    pub wall_seconds: u64,
    pub env: &'static [(&'static str, &'static str)],
}

impl Language {
    pub const ALL: [Language; 5] = [
        Language::Rust,
        Language::Python,
        Language::JavaScript,
        Language::Go,
        Language::Shell,
    ];

    /// The language a code fence's info token names (```` ```py ````, ```` ```rs ````), if it is runnable.
    pub fn from_fence_token(token: &str) -> Option<Language> {
        match token.to_ascii_lowercase().as_str() {
            "rust" | "rs" => Some(Language::Rust),
            "python" | "py" | "python3" => Some(Language::Python),
            "javascript" | "js" | "node" | "mjs" => Some(Language::JavaScript),
            "go" | "golang" => Some(Language::Go),
            "shell" | "sh" | "bash" => Some(Language::Shell),
            _ => None,
        }
    }

    pub fn spec(self) -> LanguageSpec {
        match self {
            Language::Rust => LanguageSpec {
                default_image: "rustlang/rust:nightly-slim",
                image_env: "RUNNER_IMAGE_RUST",
                source_file: "main.rs",
                command: "rustc --edition 2024 -o /tmp/main /tmp/main.rs && exec /tmp/main",
                memory: "512m",
                wall_seconds: 30,
                env: &[],
            },
            Language::Python => LanguageSpec {
                default_image: "python:3.13-slim",
                image_env: "RUNNER_IMAGE_PYTHON",
                source_file: "main.py",
                command: "exec python3 /tmp/main.py",
                memory: "128m",
                wall_seconds: 10,
                env: &[("PYTHONDONTWRITEBYTECODE", "1"), ("PYTHONUNBUFFERED", "1")],
            },
            Language::JavaScript => LanguageSpec {
                default_image: "node:22-slim",
                image_env: "RUNNER_IMAGE_JAVASCRIPT",
                source_file: "main.mjs",
                command: "exec node /tmp/main.mjs",
                memory: "256m",
                wall_seconds: 10,
                env: &[],
            },
            Language::Go => LanguageSpec {
                default_image: "golang:1.24-alpine",
                image_env: "RUNNER_IMAGE_GO",
                source_file: "main.go",
                command: "exec go run /tmp/main.go",
                memory: "512m",
                wall_seconds: 30,
                env: &[
                    ("GOCACHE", "/tmp/go-cache"),
                    ("GOPATH", "/tmp/go"),
                    ("GOTOOLCHAIN", "local"),
                    ("CGO_ENABLED", "0"),
                ],
            },
            Language::Shell => LanguageSpec {
                default_image: "bash:5.2",
                image_env: "RUNNER_IMAGE_SHELL",
                source_file: "main.sh",
                command: "exec bash /tmp/main.sh",
                memory: "128m",
                wall_seconds: 10,
                env: &[],
            },
        }
    }

    /// The shell command that runs a project from its unpacked folder (the working directory), starting at
    /// `entry`. Paths are `./`-prefixed so a name that starts with `-` is never read as an option, and
    /// they hold only `[A-Za-z0-9._/-]` (checked by `Project::problem`), so nothing needs quoting.
    pub fn project_command(self, entry: &str, entry_dir: &str) -> String {
        match self {
            Language::Rust => {
                format!("rustc --edition 2024 -o /tmp/main ./{entry} && exec /tmp/main")
            }
            Language::Python => format!("exec python3 ./{entry}"),
            Language::JavaScript => format!("exec node ./{entry}"),
            // With a go.mod the folder is a package; without one only the entry file is compiled.
            Language::Go => format!(
                "if [ -f go.mod ]; then exec go run ./{entry_dir}; else exec go run ./{entry}; fi"
            ),
            Language::Shell => format!("exec bash ./{entry}"),
        }
    }

    /// The shell command for a task other than running the block, `None` where the language has no such task.
    /// The source is already in the language's `source_file`. A snippet without `fn main` is checked as a library, so a post
    /// that shows one function is not told the program has no entry point.
    pub fn task_command(self, task: Task) -> Option<String> {
        const CRATE_KIND: &str =
            "if grep -q 'fn main' /tmp/main.rs; then kind=bin; else kind=lib; fi; ";
        match (self, task) {
            (_, Task::Run) => None,
            (Language::Rust, Task::Check) => Some(format!(
                "{CRATE_KIND}exec rustc --edition 2024 --crate-type $kind --emit=metadata \
                 --error-format=json -o /tmp/main.rmeta /tmp/main.rs"
            )),
            (Language::Rust, Task::Clippy) => Some(format!(
                "{CRATE_KIND}exec clippy-driver --edition 2024 --crate-type $kind --emit=metadata \
                 --error-format=json -o /tmp/main.rmeta /tmp/main.rs"
            )),
            (Language::Rust, Task::Format) => {
                Some("exec rustfmt --edition 2024 --check --color never /tmp/main.rs".to_owned())
            }
            // A program is run, and a snippet that has tests instead has them run. Miri makes a folder of its own where it is
            // started, and everything but /tmp is read-only: started in / a sound program would print its output and then fail.
            (Language::Rust, Task::Miri) => Some(format!(
                "cd /tmp; miri=\"miri --edition 2024 --sysroot $MIRI_SYSROOT --error-format=json\"; \
                 if grep -q 'fn main' /tmp/main.rs; then exec $miri /tmp/main.rs; \
                 elif grep -q '#\\[test\\]' /tmp/main.rs; then exec $miri --test /tmp/main.rs -- --test-threads=1; \
                 else exit {NOTHING_TO_RUN}; fi"
            )),
            (Language::Rust, Task::Bench) => Some(BENCH_COMMAND.to_owned()),
            // One test at a time: the sandbox has one CPU, and the output then reads in order.
            (Language::Rust, Task::Test) => Some(
                "rustc --edition 2024 --test -o /tmp/main /tmp/main.rs && exec /tmp/main --test-threads=1"
                    .to_owned(),
            ),
            (Language::Python, Task::Test) => {
                Some("cd /tmp && exec python3 -m unittest -v main".to_owned())
            }
            (Language::JavaScript, Task::Test) => {
                Some("exec node --test --test-reporter=spec /tmp/main.mjs".to_owned())
            }
            _ => None,
        }
    }

    /// Whether [`Task::Test`] has a test runner for this language that needs nothing installed.
    pub fn has_tests(self) -> bool {
        self.task_command(Task::Test).is_some()
    }

    /// The shell command that runs a project's tests from its unpacked folder, `None` for a language without them.
    /// Python and JavaScript start the files named as tests (`test_queue.py`, `queue.test.mjs`) and fall back to the
    /// entry, which may hold the tests itself; Rust tests are inside the crate the entry builds.
    pub fn project_test_command(self, project: &Project) -> Option<String> {
        let named: Vec<&str> = project
            .files
            .iter()
            .map(|file| file.path.as_str())
            .filter(|path| self.is_test_file(path))
            .collect();
        let started = if named.is_empty() {
            vec![project.entry.as_str()]
        } else {
            named
        };
        match self {
            Language::Rust => Some(format!(
                "rustc --edition 2024 --test -o /tmp/main ./{} && exec /tmp/main --test-threads=1",
                project.entry
            )),
            // unittest turns a path into a module name, which a leading `./` would break, so `--` guards the names.
            Language::Python => Some(format!(
                "exec python3 -m unittest -v -- {}",
                started.join(" ")
            )),
            Language::JavaScript => Some(format!(
                "exec node --test --test-reporter=spec ./{}",
                started.join(" ./")
            )),
            Language::Go | Language::Shell => None,
        }
    }

    /// Whether a project's file is named the way the language's own test runner looks for tests.
    pub fn is_test_file(self, path: &str) -> bool {
        let name = path.rsplit('/').next().unwrap_or(path);
        match self {
            Language::Python => {
                name.ends_with(".py") && (name.starts_with("test_") || name.ends_with("_test.py"))
            }
            Language::JavaScript => [".test.mjs", ".test.js", ".test.cjs"]
                .iter()
                .any(|ending| name.ends_with(ending)),
            Language::Rust | Language::Go | Language::Shell => false,
        }
    }

    /// The image to run this language in: the environment's pin if set, else the default.
    pub fn image(self) -> String {
        self.image_for(Task::Run)
    }

    /// The image for a task: clippy, rustfmt and Miri have their own, everything else runs in the language's.
    pub fn image_for(self, task: Task) -> String {
        let spec = self.spec();
        let (variable, default) = match (self, task) {
            (Language::Rust, Task::Clippy | Task::Format | Task::Miri) => {
                (RUST_TOOLS_IMAGE_ENV, RUST_TOOLS_IMAGE)
            }
            _ => (spec.image_env, spec.default_image),
        };
        std::env::var(variable)
            .ok()
            .filter(|image| !image.trim().is_empty())
            .unwrap_or_else(|| default.to_owned())
    }

    /// Every image the runner may ask for, for `runner images`.
    pub fn images() -> Vec<String> {
        let mut images: Vec<String> = Language::ALL.iter().map(|l| l.image()).collect();
        images.push(Language::Rust.image_for(Task::Clippy));
        images.sort();
        images.dedup();
        images
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fence_aliases_resolve_case_insensitively() {
        assert_eq!(Language::from_fence_token("RS"), Some(Language::Rust));
        assert_eq!(Language::from_fence_token("py"), Some(Language::Python));
        assert_eq!(Language::from_fence_token("bash"), Some(Language::Shell));
    }

    #[test]
    fn unlisted_languages_are_not_runnable() {
        for token in ["", "sql", "c", "ruby", "powershell", "dockerfile"] {
            assert_eq!(Language::from_fence_token(token), None, "{token}");
        }
    }

    #[test]
    fn a_project_starts_from_its_entry_with_relative_paths() {
        assert_eq!(
            Language::Rust.project_command("src/main.rs", "src"),
            "rustc --edition 2024 -o /tmp/main ./src/main.rs && exec /tmp/main"
        );
        assert_eq!(
            Language::Python.project_command("main.py", "."),
            "exec python3 ./main.py"
        );
        assert!(
            Language::Go
                .project_command("cmd/x/main.go", "cmd/x")
                .contains("go run ./cmd/x")
        );
    }

    fn project(entry: &str, paths: &[&str]) -> Project {
        Project {
            entry: entry.to_owned(),
            files: paths
                .iter()
                .map(|path| crate::project::ProjectFile {
                    path: (*path).to_owned(),
                    content: "x".to_owned(),
                })
                .collect(),
        }
    }

    #[test]
    fn project_tests_start_the_files_named_as_tests_and_fall_back_to_the_entry() {
        let named = project(
            "main.py",
            &["main.py", "tests/test_queue.py", "queue_test.py"],
        );
        assert_eq!(
            Language::Python.project_test_command(&named).as_deref(),
            Some("exec python3 -m unittest -v -- tests/test_queue.py queue_test.py")
        );
        let inside = project("main.mjs", &["main.mjs", "queue.mjs"]);
        assert_eq!(
            Language::JavaScript
                .project_test_command(&inside)
                .as_deref(),
            Some("exec node --test --test-reporter=spec ./main.mjs")
        );
        assert_eq!(Language::Shell.project_test_command(&inside), None);
    }

    #[test]
    fn the_tools_image_is_tagged_with_the_nightly_its_dockerfile_installs() {
        let dockerfile = include_str!("../../../Dockerfile.rust-tools");
        let nightly = dockerfile
            .lines()
            .find_map(|line| line.strip_prefix("ARG NIGHTLY="))
            .expect("a pinned nightly");
        assert_eq!(RUST_TOOLS_IMAGE.rsplit(':').next(), Some(nightly));
    }

    #[test]
    fn every_language_has_a_pinned_image_tag() {
        for language in Language::ALL {
            let image = language.spec().default_image;
            assert!(
                image.contains(':') && !image.ends_with(":latest"),
                "{image} must carry an explicit version"
            );
        }
    }
}
