//! Application configuration, loaded from the environment. Startup-only
//! values (read exactly once, in `server::run`) live as `Config` fields;
//! values a request handler also needs (`jwt_secret`, read on every
//! login/auth check in `api::auth`) stay free functions here instead, so
//! reading them doesn't require threading `Config` through every extractor.

use crate::error::AppError;

/// The literal shipped as `api::auth`'s zero-config dev fallback. Public so
/// `server::require_jwt_secret` can compare against it instead of
/// independently re-reading `JWT_SECRET` with its own copy of this string —
/// two copies of the same fallback are exactly the kind of drift a release
/// build refusing to start over a forgotten env var must not risk.
pub const DEV_INSECURE_JWT_SECRET: &str = "dev-insecure-secret-change-me";

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    /// Address the axum server binds to.
    pub bind_addr: String,
    /// Seeded admin login (dev default: `admin`/`admin`; release requires
    /// `ADMIN_PASSWORD` — see `server::seed_admin`).
    pub admin_username: String,
    pub admin_password: Option<String>,
}

impl Config {
    pub fn from_env() -> Result<Self, AppError> {
        let database_url = std::env::var("DATABASE_URL")
            .map_err(|_| AppError::Config("DATABASE_URL is not set".into()))?;
        let bind_addr = std::env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:3001".to_owned());
        let admin_username = std::env::var("ADMIN_USERNAME").unwrap_or_else(|_| "admin".to_owned());
        let admin_password = std::env::var("ADMIN_PASSWORD").ok();
        Ok(Self {
            database_url,
            bind_addr,
            admin_username,
            admin_password,
        })
    }
}

/// JWT signing/verification secret. The fallback exists only for zero-config
/// dev runs; release builds refuse to start on it (see
/// `server::require_jwt_secret`), because this literal is public and tokens
/// signed with it are forgeable.
pub fn jwt_secret() -> String {
    std::env::var("JWT_SECRET").unwrap_or_else(|_| DEV_INSECURE_JWT_SECRET.to_owned())
}

/// Public base URL of the site (used in feeds, sitemap, and emails).
pub fn site_url() -> String {
    std::env::var("SITE_URL").unwrap_or_else(|_| "http://localhost:3000".to_owned())
}

/// GitHub's API and website, which comments talk to. Set only to point the server at a
/// stand-in when GitHub itself cannot be used.
pub fn github_api_url() -> String {
    std::env::var("GITHUB_API_URL").unwrap_or_else(|_| "https://api.github.com".to_owned())
}

pub fn github_web_url() -> String {
    std::env::var("GITHUB_WEB_URL").unwrap_or_else(|_| "https://github.com".to_owned())
}

/// The Cloudflare zone in front of the site, whose copies of public pages the server may clear (docs/EDGE-COPIES.md).
/// `None` unless both `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_PURGE_TOKEN` are set: nothing may then be kept.
pub fn cloudflare() -> Option<CloudflareZone> {
    let set = |name: &str| {
        std::env::var(name)
            .ok()
            .filter(|value| !value.trim().is_empty())
    };
    Some(CloudflareZone {
        id: set("CLOUDFLARE_ZONE_ID")?,
        purge_token: set("CLOUDFLARE_PURGE_TOKEN")?,
        api_url: set("CLOUDFLARE_API_URL")
            .unwrap_or_else(|| "https://api.cloudflare.com/client/v4".to_owned()),
    })
}

pub struct CloudflareZone {
    pub id: String,
    /// May clear the zone's cache, and nothing else.
    pub purge_token: String,
    /// Another address only to try the server against a stand-in.
    pub api_url: String,
}

/// The editor's renderer build (`just render-wasm`), served at `/api/editor/render.wasm`.
/// A `.gz` beside it is sent to browsers that accept gzip.
pub fn render_wasm_path() -> String {
    std::env::var("RENDER_WASM_PATH").unwrap_or_else(|_| {
        "./target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm".to_owned()
    })
}

/// Filesystem root for uploaded assets, served back at `/uploads/*`.
pub fn upload_dir() -> String {
    std::env::var("UPLOAD_DIR").unwrap_or_else(|_| "./uploads".to_owned())
}

/// The folder where the gateway looks for notes from this server (`infra::gateway_notes`). None without a gateway, as in development.
pub fn gateway_notes_dir() -> Option<std::path::PathBuf> {
    std::env::var("GATEWAY_NOTES_DIR")
        .ok()
        .filter(|path| !path.trim().is_empty())
        .map(std::path::PathBuf::from)
}

/// What the owner set for the assistants' contracts (docs/AGENT-PLAN.md §66): `AGENT_DOMAINS_DIR`, a folder of extra
/// contracts (one subfolder each, read at startup); `AGENT_ALLOWED_ORIGINS`, the comma-separated origins a connector may
/// point at (none by default, so no connector loads); and one secret per `AGENT_SECRET_<NAME>` variable, which a contract
/// names as `<NAME>`.
pub fn agent_domain_settings() -> crate::infra::agent::domains::DomainSettings {
    let present = |name: &str| {
        std::env::var(name)
            .ok()
            .filter(|value| !value.trim().is_empty())
    };
    crate::infra::agent::domains::DomainSettings {
        extra_dir: present("AGENT_DOMAINS_DIR").map(std::path::PathBuf::from),
        allowed_origins: present("AGENT_ALLOWED_ORIGINS")
            .map(|list| {
                list.split(',')
                    .map(|origin| origin.trim().trim_end_matches('/').to_owned())
                    .filter(|origin| !origin.is_empty())
                    .collect()
            })
            .unwrap_or_default(),
        secrets: std::env::vars()
            .filter_map(|(name, value)| {
                let secret = name.strip_prefix("AGENT_SECRET_")?;
                (!secret.is_empty() && !value.is_empty()).then(|| (secret.to_owned(), value))
            })
            .collect(),
        allow_plain_http: false,
    }
}

/// Where the sandbox runner listens and the secret it expects. Both must be set for runnable
/// code blocks to work; without them the Run button answers that the runner is not set up.
pub fn runner_endpoint() -> Option<(String, String)> {
    let url = std::env::var("RUNNER_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())?;
    let token = std::env::var("RUNNER_TOKEN")
        .ok()
        .filter(|v| !v.trim().is_empty())?;
    Some((url.trim_end_matches('/').to_owned(), token))
}

/// Where the host-side deploy agent listens and the secret it expects. Without the token the Deploy panel says the
/// agent is not set up.
pub fn deploy_agent_endpoint() -> Option<(std::path::PathBuf, String)> {
    let token = std::env::var("DEPLOY_AGENT_TOKEN")
        .ok()
        .filter(|token| token.trim().len() >= 32)?;
    let socket = std::env::var("DEPLOY_AGENT_SOCKET")
        .ok()
        .filter(|path| !path.trim().is_empty())
        .unwrap_or_else(|| "/run/genuine-deploy-agent/agent.sock".to_owned());
    Some((socket.into(), token.trim().to_owned()))
}

/// The commit this server was built from; `None` in a local build.
pub fn build_sha() -> Option<String> {
    std::env::var("BUILD_SHA")
        .ok()
        .filter(|sha| !sha.is_empty())
}

/// The repository (`owner/name`) a deploy from Settings runs its CI workflow in.
pub fn github_deploy_repository() -> String {
    std::env::var("GITHUB_DEPLOY_REPO")
        .ok()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or_else(|| "genuinebnt/genuine.dev".to_owned())
        .trim()
        .to_owned()
}

/// Shared secret the host's backup scripts present to `/api/ops/*`. Unset disables those endpoints.
pub fn ops_token() -> Option<String> {
    std::env::var("OPS_TOKEN")
        .ok()
        .filter(|token| token.trim().len() >= 16)
}
