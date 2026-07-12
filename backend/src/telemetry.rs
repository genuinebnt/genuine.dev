//! Tracing / telemetry initialization.

use tracing_subscriber::{EnvFilter, fmt};

/// Installs the global tracing subscriber. `RUST_LOG` overrides the default filter.
///
/// Release builds emit JSON (one object per line) so a log shipper can parse
/// fields without a grok pattern; dev keeps ANSI-coloured human output, which
/// JSON would only make harder to read at a terminal.
pub fn init() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,genuine_dev=debug"));
    let builder = fmt().with_env_filter(filter);
    if cfg!(debug_assertions) {
        builder.init();
    } else {
        builder.json().flatten_event(true).with_target(true).init();
    }
}
