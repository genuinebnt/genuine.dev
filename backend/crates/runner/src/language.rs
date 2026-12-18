//! The languages a reader can run, and how each one is compiled and started.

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

    /// The image to run this language in: the environment's pin if set, else the default.
    pub fn image(self) -> String {
        let spec = self.spec();
        std::env::var(spec.image_env)
            .ok()
            .filter(|image| !image.trim().is_empty())
            .unwrap_or_else(|| spec.default_image.to_owned())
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
