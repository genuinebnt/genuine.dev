//! The runner service: `runner` serves, `runner healthcheck` probes the local server,
//! `runner images` lists the sandbox images to pull.

use std::sync::Arc;

use runner::Language;
use runner::budget::DailyBudget;
use runner::execute::DockerSandbox;
use runner::sandbox::Limits;
use runner::service::{RunnerState, router};
use tokio::sync::Semaphore;

const DEFAULT_ADDRESS: &str = "0.0.0.0:3002";
const DEFAULT_CONCURRENT_RUNS: usize = 2;
const DEFAULT_DAILY_RUNS: u32 = 500;
#[cfg(feature = "wasm")]
const DEFAULT_CONCURRENT_WASM: usize = 4;

#[tokio::main]
async fn main() -> std::process::ExitCode {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    let address = std::env::var("RUNNER_BIND_ADDR").unwrap_or_else(|_| DEFAULT_ADDRESS.to_owned());
    match std::env::args().nth(1).as_deref() {
        Some("healthcheck") => return healthcheck(&address).await,
        // One image per line, so deploy/deploy.sh pulls exactly what the runner will ask for.
        Some("images") => {
            Language::ALL
                .iter()
                .for_each(|language| println!("{}", language.image()));
            return std::process::ExitCode::SUCCESS;
        }
        _ => {}
    }

    let Some(token) = std::env::var("RUNNER_TOKEN")
        .ok()
        .filter(|token| token.len() >= 16)
    else {
        tracing::error!("RUNNER_TOKEN must be set to a secret of at least 16 characters");
        return std::process::ExitCode::FAILURE;
    };
    let concurrent_runs = std::env::var("RUNNER_MAX_CONCURRENT")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(DEFAULT_CONCURRENT_RUNS);

    let daily_runs = std::env::var("RUNNER_DAILY_RUNS")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(DEFAULT_DAILY_RUNS);

    #[cfg(feature = "wasm")]
    let token_for_wasm = token.clone();
    DockerSandbox::remove_leftovers().await;
    let limits = Limits::default();
    let state = Arc::new(RunnerState {
        executor: DockerSandbox::new(limits.clone()),
        token,
        slots: Arc::new(Semaphore::new(concurrent_runs)),
        max_code_bytes: limits.max_code_bytes,
        daily_budget: DailyBudget::new(daily_runs),
    });

    let app = router(state);
    // Sandboxed tools of the assistant's contracts: on only when the owner installed a folder of reviewed modules.
    #[cfg(feature = "wasm")]
    let app = match wasm_state(&token_for_wasm) {
        Some(wasm) => app.merge(runner::wasm::router(wasm)),
        None => app,
    };
    let listener = match tokio::net::TcpListener::bind(&address).await {
        Ok(listener) => listener,
        Err(error) => {
            tracing::error!(%error, %address, "cannot bind");
            return std::process::ExitCode::FAILURE;
        }
    };
    tracing::info!(%address, concurrent_runs, daily_runs, "runner listening");
    let served = axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await;
    if let Err(error) = served {
        tracing::error!(%error, "server stopped");
        return std::process::ExitCode::FAILURE;
    }
    std::process::ExitCode::SUCCESS
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
}

/// Exit 0 when this container's own server answers `/healthz`. The runtime image has no curl.
async fn healthcheck(address: &str) -> std::process::ExitCode {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    let port = address.rsplit_once(':').map_or("3002", |(_, port)| port);
    let probe = async {
        let mut stream = tokio::net::TcpStream::connect(format!("127.0.0.1:{port}"))
            .await
            .ok()?;
        stream
            .write_all(b"GET /healthz HTTP/1.0\r\nHost: localhost\r\n\r\n")
            .await
            .ok()?;
        let mut status_line = [0u8; 12];
        stream.read_exact(&mut status_line).await.ok()?;
        status_line.ends_with(b" 200").then_some(())
    };
    match tokio::time::timeout(std::time::Duration::from_secs(3), probe).await {
        Ok(Some(())) => std::process::ExitCode::SUCCESS,
        _ => std::process::ExitCode::FAILURE,
    }
}

#[cfg(feature = "wasm")]
/// The wasm endpoint's state, when `RUNNER_WASM_DIR` names the folder of installed modules (`<sha256>.wasm` files).
fn wasm_state(token: &str) -> Option<Arc<runner::wasm::WasmState>> {
    let folder = std::env::var("RUNNER_WASM_DIR")
        .ok()
        .filter(|dir| !dir.is_empty())?;
    let concurrent = std::env::var("RUNNER_WASM_CONCURRENT")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(DEFAULT_CONCURRENT_WASM);
    tracing::info!(%folder, concurrent, "sandboxed wasm tools enabled");
    Some(Arc::new(runner::wasm::WasmState {
        modules: Arc::new(agent_wasm::Modules::new(agent_wasm::ModuleStore::new(
            folder,
        ))),
        token: token.to_owned(),
        slots: Arc::new(Semaphore::new(concurrent)),
    }))
}
