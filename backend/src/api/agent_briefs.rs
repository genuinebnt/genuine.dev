//! The change brief checker of the Extend screen (docs/redesign board A8, docs/AGENT-PLAN.md §58.2).
//!
//! Pure: it reads the brief in the request and answers with its checks and, once they pass, the text to hand over.
//! Nothing is stored, built or pushed from here.

use agent_pack::brief::{self, BriefReport, ChangeBrief, Prepared};
use axum::Json;
use axum::Router;
use axum::routing::post;
use serde::Serialize;

use super::AppState;
use super::auth::AuthUser;

pub(super) const CHECK: &str = "/admin/agent/briefs/check";

/// The brief routes.
pub fn routes() -> Router<AppState> {
    Router::new().route(CHECK, post(check))
}

#[derive(Serialize)]
struct Checked {
    #[serde(flatten)]
    report: BriefReport,
    /// Present only when every check passed, so a half-written brief cannot be handed over.
    prepared: Option<Prepared>,
}

async fn check(_owner: AuthUser, Json(brief): Json<ChangeBrief>) -> Json<Checked> {
    let report = brief::check(&brief);
    let prepared = report.ready.then(|| brief::prepare(&brief));
    Json(Checked { report, prepared })
}
