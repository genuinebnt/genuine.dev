//! The assistant's wiring into this app (docs/AGENT-PLAN.md §33): the harness itself lives in the `agent-*` crates, and
//! only what is specific to genuine.dev (its tools, its settings, its database) belongs here.

pub mod admin_ops;
pub mod admin_pack;
pub mod answer_ratings;
pub mod artifacts;
pub mod asm_pack;
pub mod assistant;
pub mod at_hand;
mod auto_model;
pub mod based_on;
pub mod blocks_pack;
pub mod browser_support;
pub mod calendar_pack;
pub mod capacity;
pub mod catalogue;
mod charted;
pub mod chat_mode;
pub mod check_pack;
pub mod code_pack;
pub mod code_secrets;
pub mod context;
pub mod cover_pack;
pub mod data_export;
pub mod dials;
pub mod dir_files;
pub mod docs_lookup;
pub mod docs_pack;
pub mod domains;
pub mod draft_code;
pub mod drafting_pack;
pub mod drafts_pack;
pub mod editor_pack;
pub mod eval_cases;
pub mod failure_causes;
pub mod figure_look;
pub mod files;
pub mod findings;
pub mod finished;
pub mod first_run;
pub mod fork;
pub mod frame_log;
pub mod given;
pub mod glossary_harvest;
pub mod glossary_pack;
pub mod governor;
pub mod grammar_pack;
pub mod guest_answers;
pub mod helpers;
pub mod ideas_pack;
pub mod imported_drafts;
pub mod imported_skills;
pub mod inbox;
pub mod inbox_settings;
pub mod interview_pack;
pub mod jobs;
pub mod journal;
pub mod journal_pack;
pub mod keeping;
pub mod kill_switches;
pub mod lifecycle_pack;
pub mod lookup_pack;
pub mod mcp_server;
pub mod mcp_tokens;
pub mod mcp_wire;
pub mod media_pack;
pub mod memory;
pub mod memory_cleanup;
pub mod memory_export;
pub mod memory_judge;
pub mod memory_merge;
pub mod memory_pack;
pub mod memory_scope;
pub mod memory_verdicts;
pub mod metadata_pack;
pub mod metered;
pub mod moderation_pack;
pub mod notes_pack;
pub mod notifications_pack;
pub mod npm_types;
pub mod operations_pack;
pub mod panel_pack;
pub mod passages_pack;
pub mod pinned_answers;
pub mod places;
pub mod proposals;
pub mod publish_links;
pub mod quota;
pub mod reader_context;
pub mod receivers;
pub mod records;
pub mod redirects_pack;
pub mod removals_pack;
pub mod replace_pack;
pub mod replay;
pub mod reply;
pub mod reply_pack;
pub mod research_pack;
pub mod resolve_pack;
pub mod retention;
pub mod reviews_pack;
pub mod reworded;
pub mod route_choice;
pub mod router_port;
pub mod run_index;
pub mod run_limits;
pub mod run_notes;
pub mod run_notices;
pub mod run_requests;
pub mod run_snapshots;
pub mod run_stats;
pub mod run_tests;
pub mod sample_pack;
pub mod series_pack;
pub mod servers;
pub mod servers_pack;
pub mod settings_pack;
pub mod site_pack;
pub mod skill_archive;
pub mod skill_log;
pub mod social_pack;
pub mod spec_agents;
pub mod stores;
pub mod style_sheet;
pub mod tags_pack;
mod thinking;
pub mod thread_clear;
pub mod thread_search;
pub mod threads;
pub mod tool_usage;
pub mod turn_search;
pub mod undo;
pub mod verify;
pub mod views_pack;
pub mod voice;
pub mod waiting;
pub mod web_pack;
pub mod workflow_checks;
pub mod workflow_starters;
pub mod workflows;
mod writes;

pub use router_port::ASSISTANT_RUN_HEADER;

use std::sync::Arc;

use agent_core::ErrorClass;
use agent_model_rig::RigModel;
use agent_ports::{
    BoxFuture, ChunkSink, FileSource, ModelError, ModelPort, ModelRequest, ModelResponse,
};
use agent_runtime::router::{Chain, Models};
use agent_store_postgres::{PgLedger, PgRunStore};
use sqlx::PgPool;

use self::metered::Metered;

use crate::domain::{AiSettings, ExtraModel, ModelTier};
use crate::error::AppError;
use crate::infra::ai::{completion_model, output_cap, resolve_api_key, senses};
use crate::infra::ai_usage::Call;

/// The most one assistant step may write. A run's total is bounded by its own budget; this only stops a single runaway
/// reply.
const MAX_STEP_TOKENS: u64 = 4_096;

/// The models an agent's route can name, built from the same provider settings every other AI feature uses, so one key,
/// one base URL check and one monthly cap serve them all. `balanced` is the main model. `fast` is the smaller one the
/// owner may set beside it (or an extra model of the fast tier), `deep` the largest (an extra model of the deep tier);
/// each is the main model itself when none is set. `deep` has the main model behind it for when it is unavailable. `fast`
/// has none, because it answers readers, and whether they may use the owner's model is the owner's choice
/// ([`crate::domain::ModelSharing`]); an agent of the owner's names `balanced` as its fallback.
/// Every extra model is also a route under its own name, with no fallback: a panel that asks two routes must not get
/// the same model twice because one was down. An extra model that cannot be built (no key) is left out and logged, so
/// it never stops the assistant. The main model and the readers' may be of two providers: one whose key is missing is
/// there but answers nothing, so the other still works and nobody is passed on to a model they were not given. Every request any of them sends is written down for `call`.
pub async fn models_from_settings(
    settings: &AiSettings,
    extras: &[ExtraModel],
    files: Arc<dyn FileSource>,
    call: &Call,
) -> Result<Models, AppError> {
    let readers = settings.clone().fast_route();
    if resolve_api_key(settings).is_none() && resolve_api_key(&readers).is_none() {
        return Err(AppError::Ai(
            "no API key configured for the active AI provider".into(),
        ));
    }
    let main = model_or_keyless(settings, &files, call).await?;
    let mut built: Vec<(&ExtraModel, Arc<dyn ModelPort>)> = Vec::new();
    for extra in extras {
        let extra_settings = crate::infra::ai::extra_as_settings(extra);
        let Some(key) = resolve_api_key(&extra_settings) else {
            tracing::warn!(route = %extra.route, "an extra model has no API key and was left out");
            continue;
        };
        match rig_model(&extra_settings, key, &files, call).await {
            Ok(model) => built.push((extra, Arc::new(model))),
            Err(error) => {
                tracing::warn!(route = %extra.route, %error, "an extra model could not be built and was left out");
            }
        }
    }
    let of_tier = |tier: ModelTier| {
        built
            .iter()
            .find(|(extra, _)| extra.tier == tier)
            .map(|(_, model)| model.clone())
    };

    let set_beside = match settings.fast_model_name() {
        Some(_) => None,
        None => of_tier(ModelTier::Fast),
    };
    let smaller = match set_beside {
        Some(model) => Some(model),
        // One model for both is built twice when it thinks harder for the owner: readers get its usual answers.
        None if readers.same_model(settings) && readers.thinking == settings.thinking => None,
        None => Some(model_or_keyless(&readers, &files, call).await?),
    };

    let mut models = by_size(main, smaller, of_tier(ModelTier::Deep));
    for (extra, model) in built {
        models = models.with(extra.route.clone(), model);
    }
    Ok(models)
}

/// The three sizes a contract may name, over the main model and the ones the owner set beside it.
fn by_size(
    main: Arc<dyn ModelPort>,
    smaller: Option<Arc<dyn ModelPort>>,
    largest: Option<Arc<dyn ModelPort>>,
) -> Models {
    let deep = largest.map_or_else(
        || main.clone(),
        |model| Arc::new(Chain::of(vec![model, main.clone()])) as Arc<dyn ModelPort>,
    );
    Models::new()
        .with("fast", smaller.unwrap_or_else(|| main.clone()))
        .with("deep", deep)
        .with("balanced", main)
}

/// The name of the model behind the `fast` route, which is the one readers are answered by. Chooses as
/// [`models_from_settings`] does.
pub fn fast_model_in_use(settings: &AiSettings, extras: &[ExtraModel]) -> String {
    settings
        .fast_model_name()
        .map(str::to_owned)
        .or_else(|| {
            extras
                .iter()
                .find(|extra| {
                    extra.tier == ModelTier::Fast
                        && crate::infra::ai::resolve_extra_key(extra).is_some()
                })
                .and_then(ExtraModel::model_name)
        })
        .unwrap_or_else(|| settings.model.clone())
}

/// Whether a reader's question can be answered: by their own model, or by the owner's when readers may use it.
pub fn readers_can_be_answered(settings: &AiSettings) -> bool {
    resolve_api_key(&settings.clone().fast_route()).is_some()
        || (settings.sharing.readers_may_use_main && resolve_api_key(settings).is_some())
}

/// A model whose provider has no key: every request to it fails at once, as one the provider refused.
struct Keyless;

impl ModelPort for Keyless {
    fn complete<'a>(
        &'a self,
        _request: ModelRequest,
        _sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(async {
            Err(ModelError {
                class: ErrorClass::Auth,
                retry_after_ms: None,
                message: "the provider of this model has no API key".to_owned(),
            })
        })
    }
}

async fn model_or_keyless(
    settings: &AiSettings,
    files: &Arc<dyn FileSource>,
    call: &Call,
) -> Result<Arc<dyn ModelPort>, AppError> {
    Ok(match resolve_api_key(settings) {
        Some(key) => Arc::new(rig_model(settings, key, files, call).await?),
        None => Arc::new(Keyless),
    })
}

async fn rig_model(
    settings: &AiSettings,
    api_key: String,
    files: &Arc<dyn FileSource>,
    call: &Call,
) -> Result<Metered<RigModel>, AppError> {
    let model = completion_model(settings, api_key).await?;
    let thinking = settings.thinking;
    let longest_answer = output_cap(settings, MAX_STEP_TOKENS + thinking.extra_room()).await;
    let mut inner = RigModel::new(model)
        .with_max_tokens(longest_answer)
        .with_effort(move |request| thinking.effort(request))
        .with_files(files.clone(), senses::of(settings).await.reads);
    if let Some(pricing) = call.charged(settings).await {
        inner = inner.with_pricing(pricing);
    }
    Ok(Metered {
        inner,
        call: call.clone(),
        provider: settings.provider.key(),
        model: settings.model.clone(),
        longest_answer,
    })
}

/// Reads runs back from the app's own database, in the tables migration 0080 created. A live run records itself through
/// [`governor::Governor::run_log`].
pub fn run_store(pool: PgPool) -> PgRunStore {
    PgRunStore::new(pool)
}

/// Where calls with an effect are recorded so a retry cannot repeat them: the table migration 0081 created.
pub fn ledger(pool: PgPool) -> PgLedger {
    PgLedger::new(pool)
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use agent_core::{ErrorClass, Usage};
    use agent_ports::{
        BoxFuture, FileSource, ModelError, ModelPort, ModelRequest, ModelResponse, NullSink,
    };
    use agent_testkit::ScriptedModel;
    use sqlx::PgPool;

    use crate::domain::{AiFeature, AiProviderKind, AiSettings, ExtraModel, ModelTier};
    use crate::infra::ai_usage::Call;

    struct NoFiles;

    impl FileSource for NoFiles {
        fn read<'a>(&'a self, _id: &'a str) -> BoxFuture<'a, Result<Option<Vec<u8>>, String>> {
            Box::pin(async { Ok(None) })
        }
    }

    fn call() -> Call {
        let nowhere = PgPool::connect_lazy("postgres://nobody@localhost/none").expect("an address");
        Call::owners(&nowhere, AiFeature::Agent, "Test")
    }

    #[tokio::test]
    async fn every_route_a_contract_may_name_has_a_model_with_or_without_a_fast_model() {
        let mut settings = AiSettings::default_unconfigured();
        settings.provider = AiProviderKind::Anthropic;
        settings
            .api_keys
            .set(AiProviderKind::Anthropic, Some("sk-test".to_owned()));
        for fast in [None, Some("claude-haiku-5".to_owned())] {
            settings.fast_model = fast;
            let models = super::models_from_settings(&settings, &[], Arc::new(NoFiles), &call())
                .await
                .expect("models");
            assert_eq!(
                models.names().collect::<Vec<_>>(),
                ["balanced", "deep", "fast"]
            );
            assert!(models.chain("fast", &[]).is_ok());
        }
    }

    fn unavailable() -> Arc<ScriptedModel> {
        Arc::new(ScriptedModel::new(vec![Err(ModelError {
            class: ErrorClass::Auth,
            retry_after_ms: None,
            message: "down".to_owned(),
        })]))
    }

    fn question() -> ModelRequest {
        ModelRequest {
            step: 0,
            messages: vec![],
            tools: vec![],
        }
    }

    fn answering(text: &str) -> Arc<ScriptedModel> {
        Arc::new(ScriptedModel::new(vec![Ok(ModelResponse {
            text: text.to_owned(),
            calls: vec![],
            usage: Usage::default(),
        })]))
    }

    #[tokio::test]
    async fn a_reader_is_not_passed_on_to_the_main_model_when_the_smaller_one_is_down() {
        let main = answering("from the main model");
        let models = super::by_size(main.clone(), Some(unavailable()), None);

        // The readers' agent names `fast` and nothing behind it.
        let readers = models.chain("fast", &[]).expect("a route");
        let outcome = readers.complete(question(), &mut NullSink).await;

        assert!(outcome.is_err());
        assert!(main.requests().is_empty(), "the main model was asked");
    }

    #[tokio::test]
    async fn the_owners_largest_model_still_has_the_main_one_behind_it() {
        let main = answering("from the main model");
        let models = super::by_size(main, None, Some(unavailable()));

        let reply = models
            .chain("deep", &[])
            .expect("a route")
            .complete(question(), &mut NullSink)
            .await
            .expect("an answer");

        assert_eq!(reply.text, "from the main model");
    }

    #[test]
    fn readers_are_answered_by_the_smaller_model_when_there_is_one() {
        let mut settings = AiSettings::default_unconfigured();
        settings.model = "strong".to_owned();
        assert_eq!(super::fast_model_in_use(&settings, &[]), "strong");

        let extra = ExtraModel {
            route: "quick".to_owned(),
            provider: AiProviderKind::Anthropic,
            model: Some("added".to_owned()),
            tier: ModelTier::Fast,
            api_key: Some("sk-extra".to_owned()),
            base_url: None,
        };
        let extras = [extra];
        assert_eq!(super::fast_model_in_use(&settings, &extras), "added");

        settings.fast_model = Some("light".to_owned());
        assert_eq!(super::fast_model_in_use(&settings, &extras), "light");
    }

    #[tokio::test]
    async fn extra_models_become_routes_and_one_without_a_key_is_left_out() {
        let mut settings = AiSettings::default_unconfigured();
        settings
            .api_keys
            .set(AiProviderKind::Anthropic, Some("sk-test".to_owned()));
        let extra = |route: &str, tier, key: Option<&str>| ExtraModel {
            route: route.to_owned(),
            provider: AiProviderKind::Anthropic,
            model: None,
            tier,
            api_key: key.map(str::to_owned),
            base_url: None,
        };
        // The environment key of the provider would fill a missing one, so this checks the stored case only.
        let with_env = std::env::var_os("ANTHROPIC_API_KEY").is_some();
        let extras = [
            extra("opus", ModelTier::Deep, Some("sk-extra")),
            extra("quick", ModelTier::Fast, Some("sk-extra")),
            extra("nokey", ModelTier::Balanced, None),
        ];
        let models = super::models_from_settings(&settings, &extras, Arc::new(NoFiles), &call())
            .await
            .expect("models");
        let mut names: Vec<_> = models.names().collect();
        names.sort_unstable();
        let expected: &[&str] = if with_env {
            &["balanced", "deep", "fast", "nokey", "opus", "quick"]
        } else {
            &["balanced", "deep", "fast", "opus", "quick"]
        };
        assert_eq!(names, expected);
        assert!(models.chain("opus", &[]).is_ok());
    }

    /// The crate ships its tables as `MIGRATION_SQL`; the app applies a numbered copy. They must not drift, or a crate
    /// test would pass against tables the app never created.
    #[test]
    fn the_run_log_migration_matches_the_crates_own_sql() {
        let app_copy = include_str!("../../../migrations/0080_agent_runs.sql");
        assert_eq!(app_copy, agent_store_postgres::MIGRATION_SQL);
    }

    #[test]
    fn the_ledger_migration_matches_the_crates_own_sql() {
        let app_copy = include_str!("../../../migrations/0081_agent_ledger.sql");
        assert_eq!(app_copy, agent_store_postgres::LEDGER_MIGRATION_SQL);
    }
}
