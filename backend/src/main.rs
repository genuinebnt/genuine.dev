#[tokio::main]
async fn main() {
    genuine_dev::telemetry::init();
    let result = genuine_dev::server::run().await;
    // One-shot, bounded flush of any batched OTel spans on the way out — the
    // runtime is already winding down, so blocking briefly here starves nothing.
    genuine_dev::telemetry::shutdown();
    if let Err(err) = result {
        tracing::error!("fatal: {err}");
        std::process::exit(1);
    }
}
