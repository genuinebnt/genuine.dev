use genuine_dev::infra::grammar_worker;

fn main() {
    if std::env::args().nth(1).as_deref() == Some(grammar_worker::ARGUMENT) {
        if let Err(error) = grammar_worker::serve() {
            eprintln!("the writing checker stopped: {error}");
            std::process::exit(1);
        }
        return;
    }
    genuine_dev::heap::configure();
    run_site();
}

#[tokio::main]
async fn run_site() {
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
