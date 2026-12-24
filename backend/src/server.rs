//! Application bootstrap: load config, connect the DB, run migrations, seed demo
//! data, build the router, and serve with graceful shutdown.

use axum::Router;
use axum::extract::MatchedPath;
use axum::http::{HeaderName, HeaderValue, Request, header};
use axum::response::IntoResponse;
use tower::ServiceBuilder;
use tower_http::cors::CorsLayer;
use tower_http::request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;
use tower_http::trace::TraceLayer;
use tracing::field::Empty;

use crate::api::AppState;
use crate::config::Config;
use crate::infra::edge_copies::EdgeCopies;

type BoxError = Box<dyn std::error::Error>;

pub async fn run() -> Result<(), BoxError> {
    load_env();
    let config = Config::from_env()?;
    require_jwt_secret()?;

    let pool = crate::infra::db::connect(&config.database_url).await?;
    crate::infra::db::migrate(&pool).await?;
    tracing::info!("database connected, migrations applied");

    seed_content(&pool).await?;
    seed_admin(&pool, &config).await?;
    restore_sessions_cutoff(&pool).await?;
    restore_revoked_sessions(&pool).await?;
    crate::infra::rerender::spawn_refresh(pool.clone());
    crate::heap::spawn_trimmer();

    crate::infra::grammar_worker::use_program(std::env::current_exe()?);
    let state = AppState {
        edge_copies: EdgeCopies::spawn(
            crate::config::cloudflare(),
            &crate::config::site_url(),
            config.database_url.clone(),
        ),
        ..AppState::new(pool)
    };
    crate::api::maintenance::keep_notes(state.clone());
    state.github_publisher.spawn_worker();
    crate::infra::content_backup::spawn_scheduled_worker(
        state.pool.clone(),
        state.notifications.clone(),
    );
    crate::infra::restore_drill::spawn_monthly_worker(
        state.pool.clone(),
        state.notifications.clone(),
        crate::config::upload_dir(),
    );
    crate::infra::scheduler::spawn_clock(state.pool.clone(), state.notifications.clone());
    crate::infra::live_changes::spawn(config.database_url.clone(), state.notifications.clone());
    crate::infra::agent::glossary_harvest::spawn(
        state.run_pool.0.clone(),
        state.run_stores.clone(),
    );
    crate::infra::events::spawn(
        state.pool.clone(),
        crate::infra::agent::run_notices::RunNotices::new(
            state.pool.clone(),
            state.notifications.clone(),
        ),
    );
    crate::infra::events::spawn(
        state.pool.clone(),
        crate::infra::agent::workflows::WorkflowEvents::new(state.pool.clone()),
    );
    crate::infra::events::spawn(
        state.pool.clone(),
        crate::infra::agent::publish_links::PublishLinks::new(
            state.pool.clone(),
            state.stores.clone(),
        ),
    );

    // Ensure the uploads dir exists so `ServeDir` and the upload handler agree.
    let upload_dir = crate::config::upload_dir();
    tokio::fs::create_dir_all(&upload_dir).await?;

    // The packs the owner switched off, before any run is built.
    state.agent_domains.restore_switches(&state.pool).await;
    state.agent_domains.restore_swarm(&state.pool).await;
    state
        .agent_domains
        .restore_connector_approvals(&state.pool)
        .await;
    if let Err(error) = state.agent_domains.mount_servers(&state.pool).await {
        tracing::error!(%error, "the connected tool servers could not be read; the assistant starts without them");
    }
    // Runs a stop cut off carry on from their logs (plan §62 B3); the hub refuses nothing yet, so this can start at once.
    let resuming = state.clone();
    tokio::spawn(async move {
        crate::api::resume_unfinished(resuming.clone()).await;
        // After it: until then a turn the stop cut off still says it is being answered.
        crate::api::start_waiting(resuming).await;
    });
    crate::api::start_jobs(&state).await;
    let hubs = (
        state.agent_hub.clone(),
        state.guest_hub.0.clone(),
        state.agent_domains.helper_hub(),
    );

    // The assistants' endpoint tools go through the app's own routes; they exist only now.
    state
        .agent_domains
        // The same audit layer as the public router, so a change the assistant makes for the owner is in the log.
        .attach_router(
            crate::api::router()
                .route_layer(axum::middleware::from_fn_with_state(
                    state.run_pool.0.clone(),
                    crate::infra::audit::capture,
                ))
                .with_state(state.for_runs()),
        )?;
    let app = build_router(state, upload_dir);
    let listener = tokio::net::TcpListener::bind(&config.bind_addr).await?;
    tracing::info!("listening on http://{}", config.bind_addr);
    let (drained, drained_rx) = tokio::sync::oneshot::channel();
    let serve = axum::serve(
        listener,
        app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal(hubs, drained));
    // A stream of a run that outlived the drain would hold graceful shutdown open for minutes; past a short grace it is
    // cut, and that run is carried on at the next start.
    tokio::select! {
        served = serve => served?,
        () = async {
            if drained_rx.await.is_ok() {
                tokio::time::sleep(AFTER_DRAIN).await;
            } else {
                std::future::pending::<()>().await;
            }
        } => tracing::warn!("open connections were cut after the drain"),
    }
    Ok(())
}

/// How long live assistant runs get to finish after a stop signal before the process exits anyway.
const DRAIN_PATIENCE: std::time::Duration = std::time::Duration::from_secs(20);
/// How long other open connections get after the drain.
const AFTER_DRAIN: std::time::Duration = std::time::Duration::from_secs(5);

/// Header carrying the per-request correlation id, set by us if the caller
/// (or an upstream proxy) didn't already supply one.
const REQUEST_ID_HEADER: &str = "x-request-id";

/// Whether an upload path reaches into a dot folder (the shelf of deleted uploads waiting for Undo). Percent-encoded dots
/// count, because the file server decodes the path before it looks on disk.
fn reaches_hidden_folder(path: &str) -> bool {
    path.split('/').any(|segment| {
        segment.starts_with('.')
            || segment
                .get(..3)
                .is_some_and(|c| c.eq_ignore_ascii_case("%2e"))
    })
}

/// Every upload is stored under a fresh random name and never rewritten, so a copy can be kept for good.
/// Only found files get the header: a cached 404 would outlive an undo that brings the file back.
async fn cache_stored_upload(mut response: axum::response::Response) -> axum::response::Response {
    if response.status().is_success() || response.status() == axum::http::StatusCode::NOT_MODIFIED {
        response.headers_mut().insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
    }
    response
}

async fn refuse_hidden_upload(
    request: axum::extract::Request,
    next: axum::middleware::Next,
) -> axum::response::Response {
    if reaches_hidden_folder(request.uri().path()) {
        return axum::http::StatusCode::NOT_FOUND.into_response();
    }
    next.run(request).await
}

fn build_router(state: AppState, upload_dir: String) -> Router {
    // Uploads may include SVG, which can carry scripts and is served same-origin as
    // the post HTML that embeds it. `sandbox` neuters scripts when an upload is
    // opened directly; `nosniff` stops content-type second-guessing.
    let uploads = ServiceBuilder::new()
        .layer(axum::middleware::map_response(cache_stored_upload))
        .layer(axum::middleware::from_fn(refuse_hidden_upload))
        .layer(SetResponseHeaderLayer::overriding(
            header::CONTENT_SECURITY_POLICY,
            HeaderValue::from_static("sandbox"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .service(ServeDir::new(upload_dir));

    let request_id_header = axum::http::HeaderName::from_static(REQUEST_ID_HEADER);
    let (prometheus_layer, metric_handle) = axum_prometheus::PrometheusMetricLayer::pair();

    // The editor loads this once per session. `no-cache` revalidates with If-Modified-Since, so a
    // deploy reaches the editor on its next load and an unchanged build costs a 304.
    let render_wasm = ServiceBuilder::new()
        .layer(SetResponseHeaderLayer::overriding(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-cache"),
        ))
        .service(
            ServeFile::new(crate::config::render_wasm_path())
                .precompressed_br()
                .precompressed_gzip(),
        );

    crate::api::router()
        .route_layer(axum::middleware::from_fn_with_state(
            state.pool.clone(),
            crate::api::sessions::note_activity,
        ))
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            crate::api::site_notice::hold_admin_writes_during_deploy,
        ))
        // Route-level, not router-level: the audit log needs the matched route pattern, which
        // only exists once routing has run.
        .route_layer(axum::middleware::from_fn_with_state(
            state.pool.clone(),
            crate::infra::audit::capture,
        ))
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            crate::api::mark_copies,
        ))
        .nest_service("/uploads", uploads)
        .route_service("/api/editor/render.wasm", render_wasm)
        // Production's Caddyfile already sets these at the TLS-terminating edge
        // (HSTS there too, which only makes sense over HTTPS — that's Caddy's
        // job, not this backend's). Setting them here too is defense in depth
        // for anything that reaches this backend directly — the docker-internal
        // network, a local dev server with no reverse proxy in front — so the
        // API doesn't rely on the proxy always being there. Caddy's `header`
        // directive overwrites rather than duplicates, so this is harmless
        // when both are in the response path.
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::REFERRER_POLICY,
            HeaderValue::from_static("strict-origin-when-cross-origin"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("permissions-policy"),
            HeaderValue::from_static("camera=(), microphone=(), geolocation=()"),
        ))
        // Innermost of the response layers so it sees a handler's panic and 5xx before
        // anything rewrites them.
        .layer(axum::middleware::from_fn_with_state(
            state.clone(),
            crate::api::errors::capture,
        ))
        // First-party request metrics for the analytics dashboard (off the hot path).
        // Scoped to just these routes so Prometheus scraping /metrics below doesn't
        // pollute visitor analytics.
        .layer(axum::middleware::from_fn_with_state(
            state.request_log.clone(),
            crate::infra::analytics::capture,
        ))
        // Not proxied to the public internet by Caddy (see Caddyfile) — reachable
        // only inside the docker network, for a Prometheus scraper to hit directly.
        .route(
            "/metrics",
            axum::routing::get(move || async move { metric_handle.render() }),
        )
        .layer(prometheus_layer)
        // Correlation id set before the trace span is created, so every log line
        // and the span itself can be tied back to one request; propagated onto the
        // response so a caller (or an upstream proxy) can match it up too.
        .layer(
            ServiceBuilder::new()
                .layer(SetRequestIdLayer::new(
                    request_id_header.clone(),
                    MakeRequestUuid,
                ))
                .layer(
                    TraceLayer::new_for_http()
                        .make_span_with(make_request_span)
                        .on_response(record_response),
                )
                .layer(PropagateRequestIdLayer::new(request_id_header)),
        )
        .layer(cors_layer())
        // Outermost, so every layer above this one sees the resolved client address.
        .layer(axum::middleware::from_fn(
            crate::infra::ratelimit::stamp_client_ip,
        ))
        .with_state(state)
}

/// Builds the per-request tracing span, tagging it with the correlation id set
/// by `SetRequestIdLayer` and the matched route (not the raw path, which would
/// blow up span cardinality with dynamic segments like slugs/ids).
fn make_request_span(request: &Request<axum::body::Body>) -> tracing::Span {
    let request_id = request
        .extensions()
        .get::<tower_http::request_id::RequestId>()
        .and_then(|id| id.header_value().to_str().ok())
        .unwrap_or("-")
        .to_owned();
    let matched_path = request
        .extensions()
        .get::<MatchedPath>()
        .map(MatchedPath::as_str);
    tracing::info_span!(
        "http_request",
        method = %request.method(),
        path = matched_path,
        request_id = %request_id,
        status = Empty,
        latency_ms = Empty,
    )
}

/// Fills in the `status`/`latency_ms` fields left empty by [`make_request_span`]
/// and logs the completed request. Replaces `TraceLayer`'s default `on_response`
/// entirely, so this must emit the event itself — recording span fields alone
/// produces no output.
fn record_response<B>(
    response: &axum::http::Response<B>,
    latency: std::time::Duration,
    span: &tracing::Span,
) {
    span.record("status", response.status().as_u16());
    span.record("latency_ms", latency.as_millis());
    tracing::info!(parent: span, "finished processing request");
}

/// The response headers the frontend reads, which a browser hides from a page on another port unless they are named.
const READ_BY_PAGES: [&str; 6] = [
    "x-thread-id",
    "x-frames-behind",
    "x-import-folder",
    "x-import-name",
    "retry-after",
    "server-timing",
];

/// Dev allows any origin (the frontend dev server runs on its own port). Release
/// scopes CORS to the public site origin — in production the frontend proxies
/// `/api` same-origin anyway, so cross-origin browser access is not a use case.
fn cors_layer() -> CorsLayer {
    if cfg!(debug_assertions) {
        // Not `permissive()`: that one leaves cookies out, and the owner's sign-in is one. With cookies no wildcard may name
        // the headers a page can read, so they are listed.
        return CorsLayer::very_permissive()
            .expose_headers(READ_BY_PAGES.map(HeaderName::from_static));
    }
    match crate::config::site_url().parse::<HeaderValue>() {
        Ok(origin) => CorsLayer::new()
            .allow_origin(origin)
            .allow_methods(tower_http::cors::Any)
            .allow_headers(tower_http::cors::Any),
        Err(_) => {
            tracing::warn!("SITE_URL is not a valid origin; browsers get no CORS access");
            CorsLayer::new()
        }
    }
}

fn load_env() {
    // Dev: project `.env` wins over any stray global var. Release: real env vars win.
    #[cfg(debug_assertions)]
    let _ = dotenvy::dotenv_override();
    #[cfg(not(debug_assertions))]
    let _ = dotenvy::dotenv();
}

/// Release builds refuse to start without `JWT_SECRET`: the dev fallback used by
/// `api::auth` is a literal published in this repo, so any token signed with it is
/// forgeable — a deploy that forgot the variable must fail here, not serve.
fn require_jwt_secret() -> Result<(), BoxError> {
    #[cfg(not(debug_assertions))]
    {
        let secret = crate::config::jwt_secret();
        if secret.trim().is_empty() || secret == crate::config::DEV_INSECURE_JWT_SECRET {
            return Err("JWT_SECRET must be set in release builds".into());
        }
    }
    Ok(())
}

/// Demo content and demo activity, in dev and production alike while the owner
/// keeps the seed on the live site (ADR-065, ADR-067) and has not switched it off in
/// Settings. It only adds what is missing and never re-adds what the owner deleted.
async fn seed_content(pool: &sqlx::PgPool) -> Result<(), BoxError> {
    crate::infra::seed_control::apply_choice(pool).await?;
    Ok(())
}

/// Admin user: requires `ADMIN_PASSWORD` in production; defaults to admin/admin in dev.
/// Puts the sessions the owner ended from Settings back after a restart, for the same reason.
async fn restore_revoked_sessions(pool: &sqlx::PgPool) -> Result<(), BoxError> {
    for id in crate::infra::sessions::PgSessionRepository::new(pool.clone())
        .revoked_ids()
        .await?
    {
        crate::api::auth::refuse_session(id);
    }
    Ok(())
}

/// Puts "Sign out everywhere" back after a restart, so a token it ended does not come back to life.
async fn restore_sessions_cutoff(pool: &sqlx::PgPool) -> Result<(), BoxError> {
    let stored = sqlx::query_scalar::<_, serde_json::Value>(
        "select value from site_settings where key = $1",
    )
    .bind(crate::api::auth::SESSIONS_VALID_FROM_KEY)
    .fetch_optional(pool)
    .await?;
    if let Some(cutoff) = stored.and_then(|value| value.as_i64()) {
        crate::api::auth::set_sessions_valid_from(cutoff);
    }
    Ok(())
}

async fn seed_admin(pool: &sqlx::PgPool, config: &Config) -> Result<(), BoxError> {
    let fallback = if cfg!(debug_assertions) {
        Some("admin".to_owned())
    } else {
        None
    };
    let Some(password) = config.admin_password.clone().or(fallback) else {
        return Ok(());
    };
    crate::infra::auth::seed_admin(pool, &config.admin_username, &password).await?;
    Ok(())
}

/// Waits for Ctrl-C or, on Unix, SIGTERM (what `docker stop` and a deploy send), then stops the hubs taking new runs and
/// gives the live ones a little time to end (plan §62 A3).
async fn shutdown_signal(
    hubs: (
        agent_runtime::hub::Hub,
        agent_runtime::hub::Hub,
        Option<agent_runtime::hub::Hub>,
    ),
    drained: tokio::sync::oneshot::Sender<()>,
) {
    let interrupt = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut signal) => {
                signal.recv().await;
            }
            Err(_) => std::future::pending::<()>().await,
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! {
        () = interrupt => {}
        () = terminate => {}
    }
    tracing::info!("shutdown signal received, draining");
    let (owner, guests, helpers) = hubs;
    let (owner_left, guests_left, helpers_left) = tokio::join!(
        owner.drain(DRAIN_PATIENCE),
        guests.drain(DRAIN_PATIENCE),
        async {
            match &helpers {
                Some(hub) => hub.drain(DRAIN_PATIENCE).await,
                None => 0,
            }
        }
    );
    // A helper's parent is the owner's run, which the next start carries on, and that run asks again.
    let _ = helpers_left;
    if owner_left + guests_left > 0 {
        tracing::info!(
            owner_left,
            guests_left,
            "runs still live after the drain; the next start carries the owner's on"
        );
    }
    let _ = drained.send(());
}

#[cfg(test)]
mod tests {
    use super::reaches_hidden_folder;

    #[test]
    fn uploads_can_not_be_read_from_the_shelf_however_the_dot_is_written() {
        for hidden in [
            "/.shelf/a.png/a.png",
            "/.env",
            "/%2eshelf/a.png/a.png",
            "/%2Eshelf/a.png/a.png",
        ] {
            assert!(reaches_hidden_folder(hidden), "{hidden}");
        }
        assert!(!reaches_hidden_folder("/a-1000x500.png"));
    }
}
