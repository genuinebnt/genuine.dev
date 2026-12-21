//! Runs one request in a throwaway container and reports what it prints.

use std::process::Stdio;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::process::Command;
use tokio::sync::{Notify, mpsc};
use uuid::Uuid;

use crate::event::{RunEvent, RunRequest};
use crate::sandbox::{CONTAINER_LABEL, Limits, docker_run_args};
use crate::utf8::Utf8Chunker;

/// Where a request runs. `DockerSandbox` in production; tests substitute a fake.
pub trait Executor: Send + Sync + 'static {
    /// Sends events until it has sent `Finished` or `Failed`. Stops early when `events` is closed
    /// (the reader left), so an abandoned run does not keep burning CPU.
    fn run(
        &self,
        request: RunRequest,
        events: mpsc::Sender<RunEvent>,
    ) -> impl Future<Output = ()> + Send;
}

pub struct DockerSandbox {
    limits: Limits,
}

impl DockerSandbox {
    pub fn new(limits: Limits) -> Self {
        Self { limits }
    }

    /// Removes containers an earlier runner left behind when it was killed mid-run.
    pub async fn remove_leftovers() {
        let listed = Command::new("docker")
            .args(["ps", "-aq", "--filter", &format!("label={CONTAINER_LABEL}")])
            .output()
            .await;
        let Ok(listed) = listed else { return };
        let ids = String::from_utf8_lossy(&listed.stdout);
        let ids: Vec<&str> = ids.split_whitespace().collect();
        if ids.is_empty() {
            return;
        }
        tracing::warn!(
            count = ids.len(),
            "removing sandbox containers left by a previous runner"
        );
        let _ = Command::new("docker")
            .args(["rm", "-f"])
            .args(ids)
            .output()
            .await;
    }

    async fn image_is_present(image: &str) -> bool {
        Command::new("docker")
            .args(["image", "inspect", "--format", "{{.Id}}", image])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .await
            .is_ok_and(|status| status.success())
    }
}

/// State the output readers share with the waiter.
struct Shared {
    relayed_bytes: AtomicUsize,
    output_truncated: AtomicBool,
    /// Set when the caller went away or the output cap was hit; wakes the waiter to kill the container.
    stop: Notify,
}

impl Executor for DockerSandbox {
    async fn run(&self, request: RunRequest, events: mpsc::Sender<RunEvent>) {
        let language = request.language;
        let image = language.image_for(request.task);
        if !Self::image_is_present(&image).await {
            tracing::error!(%image, "sandbox image is not on this host");
            let _ = events
                .send(RunEvent::Failed {
                    message: format!("The {language:?} sandbox is still being prepared. Try again in a few minutes."),
                })
                .await;
            return;
        }

        let name = format!("sandbox-{}", Uuid::new_v4().simple());
        let args = docker_run_args(
            language,
            &image,
            &name,
            &self.limits,
            request.project.as_ref(),
            request.task,
        );
        let mut child = match Command::new("docker")
            .args(&args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
        {
            Ok(child) => child,
            Err(error) => {
                tracing::error!(%error, "could not start docker");
                let _ = events
                    .send(RunEvent::Failed {
                        message: "The sandbox is unavailable right now.".into(),
                    })
                    .await;
                return;
            }
        };
        let started = Instant::now();

        let shared = Arc::new(Shared {
            relayed_bytes: AtomicUsize::new(0),
            output_truncated: AtomicBool::new(false),
            stop: Notify::new(),
        });
        let stdout = relay(
            child.stdout.take(),
            events.clone(),
            shared.clone(),
            self.limits.max_output_bytes,
            false,
        );
        let stderr = relay(
            child.stderr.take(),
            events.clone(),
            shared.clone(),
            self.limits.max_output_bytes,
            true,
        );
        if let Some(mut stdin) = child.stdin.take() {
            let code = match &request.project {
                Some(project) => project.to_tar(),
                None => request.code.into_bytes(),
            };
            // Dropping stdin afterwards is the end-of-file `cat` waits for.
            tokio::spawn(async move {
                let _ = stdin.write_all(&code).await;
            });
        }

        let budget = Duration::from_secs(language.spec().wall_seconds);
        let mut timed_out = false;
        let status = tokio::select! {
            status = child.wait() => status.ok(),
            () = tokio::time::sleep(budget) => { timed_out = true; None }
            () = shared.stop.notified() => None,
            () = events.closed() => None,
        };
        let exit_code = match status {
            Some(status) => status.code(),
            None => {
                kill_container(&name).await;
                let _ = child.kill().await;
                None
            }
        };
        let _ = tokio::join!(stdout, stderr);

        let _ = events
            .send(RunEvent::Finished {
                exit_code,
                timed_out,
                output_truncated: shared.output_truncated.load(Ordering::Relaxed),
                duration_ms: started.elapsed().as_millis().try_into().unwrap_or(u64::MAX),
            })
            .await;
    }
}

/// Forwards a pipe as events until it closes, enforcing the shared output cap.
fn relay<R>(
    pipe: Option<R>,
    events: mpsc::Sender<RunEvent>,
    shared: Arc<Shared>,
    cap: usize,
    is_stderr: bool,
) -> tokio::task::JoinHandle<()>
where
    R: tokio::io::AsyncRead + Unpin + Send + 'static,
{
    tokio::spawn(async move {
        let Some(mut pipe) = pipe else { return };
        let mut chunker = Utf8Chunker::default();
        let mut buffer = [0u8; 4096];
        loop {
            let read = match pipe.read(&mut buffer).await {
                Ok(0) | Err(_) => break,
                Ok(read) => read,
            };
            let before = shared.relayed_bytes.fetch_add(read, Ordering::Relaxed);
            let allowed = cap.saturating_sub(before).min(read);
            let text = chunker.push(&buffer[..allowed]);
            if !text.is_empty() && events.send(wrap(text, is_stderr)).await.is_err() {
                shared.stop.notify_one();
                return;
            }
            if allowed < read {
                shared.output_truncated.store(true, Ordering::Relaxed);
                shared.stop.notify_one();
                return;
            }
        }
        let tail = chunker.finish();
        if !tail.is_empty() {
            let _ = events.send(wrap(tail, is_stderr)).await;
        }
    })
}

fn wrap(text: String, is_stderr: bool) -> RunEvent {
    if is_stderr {
        RunEvent::Stderr { text }
    } else {
        RunEvent::Stdout { text }
    }
}

/// Killing the `docker run` client does not stop the container, so ask the daemon.
async fn kill_container(name: &str) {
    let _ = Command::new("docker").args(["kill", name]).output().await;
}
