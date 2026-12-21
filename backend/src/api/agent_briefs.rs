//! The change brief checker and the web-vetting checks of the Extend screen (docs/redesign board A8, docs/AGENT-PLAN.md §58.2).
//!
//! Pure: it reads the brief in the request and answers with its checks and, once they pass, the text to hand over.
//! Nothing is stored, built or pushed from here.

use agent_pack::brief::{self, BriefReport, ChangeBrief, Prepared};
use agent_pack::vet::{self, Candidate, Report};
use axum::Json;
use axum::Router;
use axum::routing::post;
use serde::Serialize;

use super::AppState;
use super::auth::AuthUser;

pub(super) const CHECK: &str = "/admin/agent/briefs/check";
pub(super) const VET: &str = "/admin/agent/vet";

/// The brief routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(CHECK, post(check))
        .route(VET, post(vet_candidate))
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

/// Rung 8 (plan §58.3): the fixed checks on something found on the web. Pure; nothing is fetched, mounted or installed.
async fn vet_candidate(_owner: AuthUser, Json(candidate): Json<Candidate>) -> Json<Report> {
    Json(vet::vet(&candidate))
}
