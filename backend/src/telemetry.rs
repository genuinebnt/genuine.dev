//! Tracing / telemetry initialization: structured logging plus optional
//! OpenTelemetry trace export.

use std::sync::OnceLock;
use std::time::Duration;

use opentelemetry::trace::TracerProvider as _;
use opentelemetry_otlp::WithExportConfig;
use opentelemetry_sdk::Resource;
use opentelemetry_sdk::trace::SdkTracerProvider;
use tracing_subscriber::layer::{Layered, SubscriberExt};
use tracing_subscriber::util::SubscriberInitExt;
use tracing_subscriber::{EnvFilter, Layer, Registry};

use crate::infra::timing::DatabaseTimeLayer;

/// What `fmt_layer`/`otel_layer` are stacked onto: the registry with the
/// `RUST_LOG` filter already applied.
type FilteredRegistry = Layered<EnvFilter, Registry>;

/// Kept alive for the process lifetime — dropping it would tear down the batch
/// exporter. `shutdown()` uses it to flush on the way out.
static TRACER_PROVIDER: OnceLock<SdkTracerProvider> = OnceLock::new();

/// Installs the global tracing subscriber. `RUST_LOG` overrides the default filter.
///
/// Release builds emit JSON (one object per line) so a log shipper can parse
/// fields without a grok pattern; dev keeps ANSI-coloured human output, which
/// JSON would only make harder to read at a terminal.
///
/// If `OTEL_EXPORTER_OTLP_ENDPOINT` is set, spans are additionally exported over
/// OTLP/gRPC to that collector (Phase 7, docs/ROADMAP.md); otherwise this is a
/// no-op and behaves exactly as before — a deploy without a collector pays no cost.
pub fn init() {
    let logged = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,genuine_dev=debug"));
    let (database_time, filter) = DatabaseTimeLayer::beside(logged);

    let fmt_layer: Box<dyn Layer<FilteredRegistry> + Send + Sync> = if cfg!(debug_assertions) {
        tracing_subscriber::fmt::layer().boxed()
    } else {
        tracing_subscriber::fmt::layer()
            .json()
            .flatten_event(true)
            .boxed()
    };

    tracing_subscriber::registry()
        .with(filter)
        .with(fmt_layer)
        .with(otel_layer())
        .with(database_time)
        .init();
}

/// Builds the OpenTelemetry layer when `OTEL_EXPORTER_OTLP_ENDPOINT` is set.
fn otel_layer<S>() -> Option<impl Layer<S>>
where
    S: tracing::Subscriber + for<'span> tracing_subscriber::registry::LookupSpan<'span>,
{
    let endpoint = std::env::var("OTEL_EXPORTER_OTLP_ENDPOINT").ok()?;
    let exporter = match opentelemetry_otlp::SpanExporter::builder()
        .with_tonic()
        .with_endpoint(&endpoint)
        .build()
    {
        Ok(exporter) => exporter,
        Err(err) => {
            // The tracing subscriber isn't installed yet at this point, so a
            // tracing:: call here would silently vanish — this is the one place
            // that has to reach for eprintln! instead.
            eprintln!("OTEL_EXPORTER_OTLP_ENDPOINT is set but the exporter failed to build: {err}");
            return None;
        }
    };

    let resource = Resource::builder().with_service_name("genuine-dev").build();
    let provider = SdkTracerProvider::builder()
        .with_batch_exporter(exporter)
        .with_resource(resource)
        .build();
    let tracer = provider.tracer("genuine-dev");
    let _ = TRACER_PROVIDER.set(provider);
    Some(tracing_opentelemetry::layer().with_tracer(tracer))
}

/// Flushes any batched spans before the process exits. No-op if OTel export
/// was never configured.
pub fn shutdown() {
    if let Some(provider) = TRACER_PROVIDER.get() {
        let _ = provider.shutdown_with_timeout(Duration::from_secs(3));
    }
}
