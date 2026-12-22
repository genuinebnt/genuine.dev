//! The container a run happens in, as `docker run` arguments.
//!
//! Every flag here is a security boundary (docs/ARCHITECTURE.md ADR-080). The reader's code never
//! appears in the arguments: it goes in on stdin and is written to the container's tmpfs, so
//! there is nothing to quote or inject.

use crate::event::Task;
use crate::language::Language;
use crate::project::Project;

/// Limits that do not depend on the language.
#[derive(Debug, Clone)]
pub struct Limits {
    pub cpus: &'static str,
    pub pids: &'static str,
    pub tmpfs_size: &'static str,
    /// Source size the runner accepts.
    pub max_code_bytes: usize,
    /// Stdout plus stderr the runner relays before it kills the program.
    pub max_output_bytes: usize,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            cpus: "1",
            pids: "128",
            tmpfs_size: "128m",
            max_code_bytes: 16 * 1024,
            max_output_bytes: 64 * 1024,
        }
    }
}

/// Label on every sandbox container, so a restarted runner can find and remove leftovers.
pub const CONTAINER_LABEL: &str = "genuine.runner=1";

/// `docker run` arguments (after `docker`) for one run of `language` in container `name`.
pub fn docker_run_args(
    language: Language,
    image: &str,
    name: &str,
    limits: &Limits,
    project: Option<&Project>,
    task: Task,
) -> Vec<String> {
    let spec = language.spec();
    let mut args: Vec<String> = [
        "run",
        "--rm",
        "--interactive",
        "--name",
        name,
        "--label",
        CONTAINER_LABEL,
        // No route out: code cannot reach the internet, the host, or the other compose services.
        "--network",
        "none",
        "--read-only",
        "--tmpfs",
    ]
    .map(str::to_owned)
    .to_vec();
    args.push(format!(
        "/tmp:rw,exec,nosuid,nodev,size={}",
        limits.tmpfs_size
    ));
    args.extend(
        [
            "--memory",
            spec.memory,
            // Same as --memory: no swap, so an over-limit program is killed instead of thrashing.
            "--memory-swap",
            spec.memory,
            "--cpus",
            limits.cpus,
            "--pids-limit",
            limits.pids,
            "--cap-drop",
            "ALL",
            "--security-opt",
            "no-new-privileges",
            "--ipc",
            "none",
            "--user",
            "65534:65534",
            // The attached stream is the output; keeping a copy in the daemon's log would fill the disk.
            "--log-driver",
            "none",
            // The image must already be on the host: a pull mid-run would blow the time budget.
            "--pull",
            "never",
            "-e",
            "HOME=/tmp",
        ]
        .map(str::to_owned),
    );
    for (key, value) in spec.env {
        args.push("-e".to_owned());
        args.push(format!("{key}={value}"));
    }
    args.extend(["--entrypoint", "sh"].map(str::to_owned));
    args.push(image.to_owned());
    args.push("-c".to_owned());
    args.push(match project {
        // A project arrives as a tar on stdin and is unpacked under the tmpfs, so no file name is ever
        // part of the arguments except the entry, whose characters `Project::problem` limits.
        Some(project) => format!(
            "mkdir /tmp/p && tar -x -f - -C /tmp/p && cd /tmp/p && {}",
            (task == Task::Test)
                .then(|| language.project_test_command(project))
                .flatten()
                .unwrap_or_else(|| language.project_command(&project.entry, project.entry_dir()))
        ),
        None => format!(
            "cat > /tmp/{} && {}",
            spec.source_file,
            language
                .task_command(task)
                .unwrap_or_else(|| spec.command.to_owned())
        ),
    });
    args
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args_for(language: Language) -> Vec<String> {
        docker_run_args(
            language,
            "img:1",
            "sandbox-1",
            &Limits::default(),
            None,
            Task::Run,
        )
    }

    fn has_pair(args: &[String], flag: &str, value: &str) -> bool {
        args.windows(2)
            .any(|pair| pair[0] == flag && pair[1] == value)
    }

    #[test]
    fn every_language_runs_without_network_privileges_or_a_writable_root() {
        for language in Language::ALL {
            let args = args_for(language);
            assert!(has_pair(&args, "--network", "none"), "{language:?}");
            assert!(has_pair(&args, "--cap-drop", "ALL"), "{language:?}");
            assert!(
                has_pair(&args, "--security-opt", "no-new-privileges"),
                "{language:?}"
            );
            assert!(has_pair(&args, "--user", "65534:65534"), "{language:?}");
            assert!(has_pair(&args, "--pull", "never"), "{language:?}");
            assert!(args.contains(&"--read-only".to_owned()), "{language:?}");
        }
    }

    #[test]
    fn memory_and_process_limits_are_set_and_swap_is_off() {
        let args = args_for(Language::Python);
        assert!(has_pair(&args, "--memory", "128m"));
        assert!(has_pair(&args, "--memory-swap", "128m"));
        assert!(has_pair(&args, "--pids-limit", "128"));
        assert!(has_pair(&args, "--cpus", "1"));
    }

    #[test]
    fn the_sandbox_never_gets_a_mount_privilege_or_the_host_namespaces() {
        let forbidden = [
            "--privileged",
            "-v",
            "--volume",
            "--mount",
            "--pid",
            "--cap-add",
            "--device",
            "unconfined",
        ];
        for language in Language::ALL {
            let args = args_for(language);
            for flag in forbidden {
                assert!(
                    !args.iter().any(|arg| arg == flag),
                    "{language:?} must not use {flag}"
                );
            }
            assert!(!has_pair(&args, "--network", "host"));
        }
    }

    #[test]
    fn a_project_is_unpacked_from_stdin_and_started_from_its_entry() {
        let project = Project {
            entry: "src/main.rs".to_owned(),
            files: vec![crate::project::ProjectFile {
                path: "src/main.rs".to_owned(),
                content: "fn main() { println!(\"SECRET\"); }".to_owned(),
            }],
        };
        let args = docker_run_args(
            Language::Rust,
            "img:1",
            "sandbox-1",
            &Limits::default(),
            Some(&project),
            Task::Run,
        );
        let script = args.last().expect("script");
        assert_eq!(
            script,
            "mkdir /tmp/p && tar -x -f - -C /tmp/p && cd /tmp/p && rustc --edition 2024 -o /tmp/main ./src/main.rs && exec /tmp/main"
        );
        assert!(!args.iter().any(|a| a.contains("SECRET")));
        assert!(has_pair(&args, "--network", "none"));
    }

    #[test]
    fn source_code_is_never_part_of_the_arguments() {
        let args = args_for(Language::Shell);
        let script = args.last().expect("script");
        assert_eq!(script, "cat > /tmp/main.sh && exec bash /tmp/main.sh");
    }
    #[test]
    fn a_check_runs_the_compiler_on_the_source_without_running_it() {
        let args = docker_run_args(
            Language::Rust,
            "img:1",
            "sandbox-1",
            &Limits::default(),
            None,
            Task::Check,
        );
        let script = args.last().expect("script");
        assert!(script.starts_with("cat > /tmp/main.rs && "));
        assert!(script.contains("--emit=metadata"));
        assert!(!script.contains("exec /tmp/main"));
        assert!(has_pair(&args, "--network", "none"));
    }

    #[test]
    fn only_rust_has_checks_and_a_run_stays_the_default() {
        for task in [Task::Check, Task::Clippy, Task::Format, Task::Bench] {
            assert!(Language::Rust.task_command(task).is_some());
            assert!(Language::Python.task_command(task).is_none());
        }
        assert!(Language::Rust.task_command(Task::Run).is_none());
        let run: crate::event::RunRequest =
            serde_json::from_str(r#"{"language":"rust","code":"fn main(){}"}"#).expect("request");
        assert_eq!(run.task, Task::Run);
    }

    #[test]
    fn a_timing_discards_the_programs_output_and_stops_in_time() {
        let command = Language::Rust.task_command(Task::Bench).expect("bench");
        assert!(command.contains("opt-level=3"));
        assert!(command.contains(">/dev/null 2>&1"));
        assert!(command.contains("timeout 8"));
        assert!(command.contains("-lt 15"));
    }
}
