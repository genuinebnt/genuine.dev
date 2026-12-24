//! Outbound adapter for `AiProvider`, backed by `rig-core` (ADR-026 —
//! supersedes the earlier hand-written per-provider HTTP clients now that a
//! mature Rust-native framework covers the same ground plus RAG for free).

pub mod chunking;
pub mod embeddings;
pub mod hearing;
pub mod hold_off;
pub mod model;
pub mod model_check;
pub mod model_list;
pub mod openrouter;
pub mod pipeline;
pub mod prices;
pub mod reindex;
pub mod saved_pages;
pub mod senses;
pub mod tools;
pub mod warm;

use agent_model_rig::Pricing;
use futures_util::stream::{BoxStream, StreamExt};
use rig_agent::agent::MultiTurnStreamItem;
use rig_agent::run::response::PromptError;
use rig_agent::streaming::{Item, StreamEvent};
use rig_agent::{Agent, AgentBuilder};
use rig_core::DynModel;
use rig_core::completion::{FinishReason, Message};
use rig_core::error::ErrorReport;
use rig_core::operation::Completion;
use rig_core::providers::{anthropic, gemini, openai};
use url::Url;

use crate::app::ports::{AiFile, AiRequest, AiUsage, Role};
use crate::domain::{AiProviderKind, AiSettings, ExtraModel, ProviderKeys, is_public_address};
use crate::error::AppError;
use crate::infra::ai_usage::{Call, Outcome, Sent, outcome_of_limit};

/// Where the provider settings are kept in `site_settings`.
pub const SETTINGS_KEY: &str = "ai_settings";

/// The provider settings to work with: as saved, with the one model named doing both jobs when only one is.
pub async fn load_settings(pool: &sqlx::PgPool) -> Result<AiSettings, AppError> {
    Ok(load_settings_as_saved(pool)
        .await?
        .with_one_model_for_both())
}

/// The stored provider settings, or the unconfigured defaults when none were saved or the stored value no longer fits. A
/// model left empty is empty here: for the form that edits them.
pub async fn load_settings_as_saved(pool: &sqlx::PgPool) -> Result<AiSettings, AppError> {
    use crate::app::ports::SiteSettingsRepository;
    let stored = crate::infra::repo::PgSiteSettingsRepository::new(pool.clone())
        .get(SETTINGS_KEY)
        .await?;
    let Some(value) = stored else {
        return Ok(AiSettings::default_unconfigured());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!(
            "stored {SETTINGS_KEY} did not match AiSettings shape, using default: {err}"
        );
        AiSettings::default_unconfigured()
    }))
}

/// Where the extra models are kept in `site_settings`.
pub const EXTRA_MODELS_KEY: &str = "ai_extra_models";

/// The extra models the owner has set up; none when there are none or the stored value cannot be read.
pub async fn load_extra_models(pool: &sqlx::PgPool) -> Result<Vec<ExtraModel>, AppError> {
    use crate::app::ports::SiteSettingsRepository;
    let stored = crate::infra::repo::PgSiteSettingsRepository::new(pool.clone())
        .get(EXTRA_MODELS_KEY)
        .await?;
    let Some(value) = stored else {
        return Ok(Vec::new());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!(
            "stored {EXTRA_MODELS_KEY} did not match the expected shape, using none: {err}"
        );
        Vec::new()
    }))
}

/// The key an extra model is called with: its provider's environment variable when set, as for the main model, else the
/// one stored with it.
pub fn resolve_extra_key(model: &ExtraModel) -> Option<String> {
    resolve_key(
        &ProviderKeys::one(model.provider, model.api_key.clone()),
        model.provider,
    )
}

/// An extra model as the settings the provider adapters take.
pub fn extra_as_settings(model: &ExtraModel) -> AiSettings {
    AiSettings {
        api_keys: ProviderKeys::one(model.provider, resolve_extra_key(model)),
        base_url: model.base_url.clone(),
        ..AiSettings::of(model.provider, &model.model_name().unwrap_or_default())
    }
}

/// The key the model of `settings` is asked with.
pub fn resolve_api_key(settings: &AiSettings) -> Option<String> {
    resolve_key(&settings.api_keys, settings.provider)
}

/// Resolves the API key actually used for a live request to `provider`. An env var
/// (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` or `OPENROUTER_API_KEY`), if set, always wins over whatever's
/// stored in `site_settings` — an opt-in for keeping the key out of the database
/// entirely, without complicating the default UI-editable path.
pub fn resolve_key(keys: &ProviderKeys, provider: AiProviderKind) -> Option<String> {
    let env_var = match provider {
        AiProviderKind::Anthropic => "ANTHROPIC_API_KEY",
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => "OPENAI_API_KEY",
        AiProviderKind::Gemini => "GEMINI_API_KEY",
        AiProviderKind::OpenRouter => "OPENROUTER_API_KEY",
    };
    std::env::var(env_var)
        .ok()
        .or_else(|| keys.get(provider).map(str::to_owned))
}

/// Every provider key this host holds for its models: what must never show up in a run's log or reach a model.
pub fn every_key(settings: &AiSettings, extras: &[ExtraModel]) -> impl Iterator<Item = String> {
    AiProviderKind::ALL
        .into_iter()
        .filter_map(|provider| resolve_key(&settings.api_keys, provider))
        .chain(extras.iter().filter_map(resolve_extra_key))
}

/// Leading `Role::System` messages become the agent's preamble (rig has no
/// per-message system role — Anthropic and OpenAI both take "system" as
/// out-of-band context, which is exactly what a preamble is). The trailing
/// message is always the live user turn (see `api/ai.rs` call sites, which
/// never build a request that doesn't end that way) and becomes the prompt;
/// everything in between is prior conversation history.
fn split_request(req: AiRequest) -> (String, Vec<Message>, Message) {
    let preamble = req
        .messages
        .iter()
        .filter(|m| m.role == Role::System)
        .map(|m| m.content.as_str())
        .collect::<Vec<_>>()
        .join("\n\n");

    let mut turns: Vec<Message> = req
        .messages
        .into_iter()
        .filter(|m| m.role != Role::System)
        .map(|m| match m.role {
            Role::User => Message::user(m.content),
            Role::Assistant => Message::assistant(m.content),
            Role::System => unreachable!("system messages were filtered out above"),
        })
        .collect();

    let prompt = turns.pop().unwrap_or_else(|| Message::user(""));
    (preamble, turns, prompt)
}

/// How long to wait before asking again after the `tried`-th failure, when waiting can help: the provider limits a free key per
/// minute, or says it is overloaded. `None` when asking again would only fail the same way, or when the owner has `waited` long
/// enough already.
fn worth_waiting(
    err: &PromptError,
    tried: usize,
    waited: std::time::Duration,
) -> Option<std::time::Duration> {
    let report = report_of(err)?;
    match report.http_status {
        Some(429) => {
            let asked = report.retry_after(std::time::SystemTime::now());
            // One guess when the provider gives no time; it may be a bill unpaid, which no wait clears.
            if asked.is_none() && tried > 0 {
                return None;
            }
            let wait = asked.unwrap_or(RATE_LIMIT_DEFAULT_WAIT) + RATE_LIMIT_MARGIN;
            (waited + wait <= RATE_LIMIT_MAX_WAITED).then_some(wait)
        }
        Some(status) if OVERLOADED.contains(&status) => OVERLOADED_WAITS.get(tried).copied(),
        _ => None,
    }
}

fn report_of(err: &PromptError) -> Option<ErrorReport> {
    match err {
        PromptError::Provider(provider_error) => Some(ErrorReport::from(provider_error)),
        PromptError::Report(report) => Some(report.clone()),
        _ => None,
    }
}

/// A provider that asks for a longer wait than this is past a per-minute limit (a day's quota is spent): waiting a few
/// seconds cannot help, and the owner is told when it resets.
const PER_MINUTE_LIMIT: std::time::Duration = std::time::Duration::from_secs(120);

/// What the owner reads after a 429. A spent day's quota comes with a page of JSON; only when it resets matters.
fn rate_limit_sentence(model: &str, resets_in: Option<std::time::Duration>, raw: &str) -> String {
    match resets_in {
        Some(wait) if wait <= PER_MINUTE_LIMIT => format!(
            "{model} takes only so many requests a minute on this key, and they are used up. Try again in {} s.",
            wait.as_secs() + 1
        ),
        Some(wait) => {
            let minutes = wait.as_secs().div_ceil(60);
            let resets = if minutes < 90 {
                format!("{minutes} minutes")
            } else {
                format!("{} hours", (minutes + 30) / 60)
            };
            format!(
                "The quota for {model} is used up. It resets in about {resets}; choose another model in Settings → AI to go on now."
            )
        }
        None => format!(
            "{model} rate-limited this request: {}",
            provider_sentence(raw)
        ),
    }
}

/// A free provider key is limited per minute, to 15 requests on Gemini's, and one check in the editor asks up to eight times:
/// waiting as long as the provider asks clears it, up to this long over all tries. More is better told to the owner.
const RATE_LIMIT_MAX_WAITED: std::time::Duration = std::time::Duration::from_secs(40);
const RATE_LIMIT_DEFAULT_WAIT: std::time::Duration = std::time::Duration::from_secs(3);
/// Asking on the very moment the provider names is often refused once more.
const RATE_LIMIT_MARGIN: std::time::Duration = std::time::Duration::from_millis(300);
/// What providers answer while they have more requests than they can serve (529 is Anthropic's).
const OVERLOADED: [u16; 2] = [503, 529];
const OVERLOADED_WAITS: [std::time::Duration; 2] = [
    std::time::Duration::from_secs(1),
    std::time::Duration::from_secs(4),
];

/// Maps a failed prompt into the right `AppError` variant, told with the name of the `model` as the settings have it. A 429 is expected and passes, so it has its own variant
/// (`AiRateLimited`), which the web edge maps to "wait and retry" (429) instead of the generic `Ai` error's "something is
/// broken" (502).
fn map_prompt_error(model: &str, err: PromptError) -> AppError {
    let status = match &err {
        PromptError::Provider(provider_error) => provider_error.provider_response_status(),
        PromptError::Report(report) => report.provider_response_status(),
        _ => None,
    };
    match status.map(|status| status.as_u16()) {
        Some(429) => AppError::AiRateLimited(rate_limit_sentence(
            model,
            report_of(&err).and_then(|report| report.retry_after(std::time::SystemTime::now())),
            &err.to_string(),
        )),
        // What a provider says here ("User not found.") rarely names the key.
        Some(401) => AppError::Ai(format!(
            "The provider of {model} refused the key. Check it in Settings → AI."
        )),
        Some(status) if OVERLOADED.contains(&status) => AppError::Ai(format!(
            "{model} has more requests than it can serve right now. Try again in a minute, or choose another model in Settings → AI."
        )),
        _ => AppError::Ai(format!(
            "{model} returned an error: {}",
            provider_sentence(&err.to_string())
        )),
    }
}

/// The sentence inside a provider's JSON error body (`{"error": {"message": …}}`); the whole text when there is none.
fn provider_sentence(text: &str) -> String {
    let body = text
        .find('{')
        .zip(text.rfind('}'))
        .filter(|(start, end)| start < end)
        .and_then(|(start, end)| {
            serde_json::from_str::<serde_json::Value>(&text[start..=end]).ok()
        });
    body.as_ref()
        .and_then(|body| body.pointer("/error/message"))
        .and_then(serde_json::Value::as_str)
        .map_or_else(|| text.to_owned(), str::to_owned)
}

/// Re-validates the *resolved* address of `base_url` on every request, since
/// `AiSettings::validate` only checks the literal host at save time and can't
/// catch DNS rebinding.
async fn validate_resolved_base_url(raw: &str) -> Result<(), AppError> {
    let url = Url::parse(raw).map_err(|_| AppError::Ai("base_url is not a valid URL".into()))?;
    let host = url
        .host_str()
        .ok_or_else(|| AppError::Ai("base_url must include a host".into()))?;
    let port = url.port_or_known_default().unwrap_or(443);
    let addrs = tokio::net::lookup_host((host, port))
        .await
        .map_err(|e| AppError::Ai(format!("could not resolve base_url host: {e}")))?;
    for addr in addrs {
        if !is_public_address(addr.ip()) {
            return Err(AppError::Ai(
                "base_url resolves to a loopback, link-local, or private address".into(),
            ));
        }
    }
    Ok(())
}

/// The configured provider's completion model, erased to the completion
/// operation so one agent builder serves every provider. OpenAI-compatible
/// endpoints get their resolved address re-checked first (SSRF guard).
pub(crate) async fn completion_model(
    settings: &AiSettings,
    api_key: String,
) -> Result<DynModel<Completion>, AppError> {
    Ok(match settings.provider {
        AiProviderKind::Anthropic => anthropic::Anthropic::new(api_key)
            .completion(settings.model.clone())
            .into(),
        AiProviderKind::Gemini => gemini::GeminiConfig::new(api_key)
            .client()
            .completion(settings.model.clone())
            .into(),
        AiProviderKind::OpenRouter => rig_core::providers::openrouter::new(api_key)
            .chat(settings.model.clone())
            .into(),
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
            let mut config = openai::OpenAIConfig::new(api_key);
            if let Some(base_url) = openai_base_url(settings) {
                validate_resolved_base_url(base_url).await?;
                config = config.with_base_url(base_url);
            }
            config.client().responses(settings.model.clone()).into()
        }
    })
}

/// Room for a model's thinking on top of the answer a caller asked for. Gemini, Anthropic and the models of OpenRouter count
/// thought tokens against the output cap, and the newer models always think, so a cap sized for the answer (a few hundred
/// tokens for a verdict or a summary) is spent before the first word and the reply comes back empty with
/// `finish_reason=Length`. It is a ceiling: only what is used is paid for.
const THINKING_ROOM: u64 = 8_192;

/// The output cap to send with a request to the model of `settings` for an answer of at most `answer_tokens`.
pub(crate) async fn output_cap(settings: &AiSettings, answer_tokens: u64) -> u64 {
    match settings.provider {
        AiProviderKind::Gemini | AiProviderKind::Anthropic => answer_tokens + THINKING_ROOM,
        AiProviderKind::OpenRouter => {
            routed_output_cap(openrouter::abilities(&settings.model).await, answer_tokens)
        }
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => answer_tokens,
    }
}

/// The same for a model of OpenRouter, whose makers each have their own longest answer. One that nothing is known of is taken
/// to think: too much room costs nothing, too little an empty answer.
fn routed_output_cap(abilities: Option<openrouter::Abilities>, answer_tokens: u64) -> u64 {
    let Some(abilities) = abilities else {
        return answer_tokens + THINKING_ROOM;
    };
    let wanted = if abilities.thinks {
        answer_tokens + THINKING_ROOM
    } else {
        answer_tokens
    };
    abilities
        .longest_answer
        .map_or(wanted, |longest| wanted.min(longest))
}

fn build_agent(model: DynModel<Completion>, preamble: &str, max_tokens: u64) -> Agent {
    AgentBuilder::new(model)
        .preamble(preamble)
        .max_tokens(max_tokens)
        .build()
}

/// A finished completion: the model's text and what producing it used.
pub struct Completed {
    pub text: String,
    pub usage: AiUsage,
}

/// The provider's counters as the usage log stores them; an unreported counter is 0. `charged` is what the model costs when
/// its list price does not stand ([`prices::charged`]).
pub(crate) fn usage_of(usage: &rig_core::completion::Usage, charged: Option<Pricing>) -> AiUsage {
    let (input_tokens, output_tokens) = (
        usage.input_tokens.unwrap_or(0),
        usage.output_tokens.unwrap_or(0),
    );
    AiUsage {
        input_tokens,
        output_tokens,
        cost_usd: match charged {
            // Millionths of a dollar fit a float exactly far beyond any real cost.
            Some(pricing) => {
                Some(pricing.cost_micros(input_tokens, output_tokens) as f64 / 1_000_000.0)
            }
            None => usage.cost.as_ref().map(|cost| cost.total),
        },
        cache_read_tokens: usage.cached_input_tokens.unwrap_or(0),
        cache_write_tokens: usage.cache_creation_input_tokens.unwrap_or(0),
    }
}

/// The question with `files` ahead of it.
fn with_files(question: Message, files: Vec<AiFile>) -> Result<Message, AppError> {
    let mut content = files
        .iter()
        .map(|file| {
            agent_model_rig::file_as_content(file.media_type, &file.content).ok_or_else(|| {
                AppError::Validation(format!("a model is not sent {} files", file.media_type))
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    Ok(match question {
        Message::User { content: words } if !content.is_empty() => {
            content.extend(words);
            Message::User { content }
        }
        other => other,
    })
}

/// The request `req` on its way to the model of `settings`.
fn sent(settings: &AiSettings, req: &AiRequest, call: &Call) -> Sent {
    call.sent(settings.provider.key(), &settings.model)
        .with_text(req.messages.iter().map(|message| message.content.as_str()))
}

/// How a request that brought back an answer ended.
fn ending(finish_reason: Option<&FinishReason>) -> Outcome {
    match finish_reason {
        Some(FinishReason::Length) => Outcome::CutOff,
        _ => Outcome::Ok,
    }
}

/// What a failed request comes to in the usage log.
fn failure(err: &PromptError) -> Outcome {
    match report_of(err) {
        Some(report) if report.http_status == Some(429) => outcome_of_limit(
            report.retry_after(std::time::SystemTime::now()),
            &err.to_string(),
        ),
        _ => Outcome::Failed,
    }
}

/// Runs one completion with `files` beside the request's last message: asked again after a short wait when the provider is
/// rate limiting or overloaded. Every request that leaves is written down for `call`, the refused ones too. Ask
/// [`senses::of`] first: a provider refuses a kind its model cannot read.
pub async fn complete_with(
    settings: &AiSettings,
    req: AiRequest,
    files: Vec<AiFile>,
    call: &Call,
) -> Result<Completed, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = output_cap(settings, u64::from(req.max_tokens)).await;
    let (preamble, history, prompt) = split_request(req.clone());
    let prompt = with_files(prompt, files)?;
    let model = completion_model(settings, api_key).await?;
    let charged = call.charged(settings).await;
    let agent = build_agent(model, &preamble, max_tokens);
    let mut tried = 0;
    let mut waited = std::time::Duration::ZERO;
    loop {
        let sent = sent(settings, &req, call);
        let result = agent.prompt(prompt.clone()).history(history.clone()).await;
        match result {
            Ok(response) => {
                let usage = usage_of(&response.usage, charged);
                let last = response.completion_calls().last();
                let outcome = ending(last.and_then(|step| step.finish_reason.as_ref()));
                sent.ended(outcome, &usage, &[]).await;
                return Ok(Completed {
                    usage,
                    text: response.output(),
                });
            }
            Err(err) => {
                sent.refused(failure(&err), &err.to_string()).await;
                match worth_waiting(&err, tried, waited) {
                    Some(wait) => {
                        tried += 1;
                        waited += wait;
                        tracing::warn!(
                            wait_ms = wait.as_millis() as u64,
                            "the AI provider is rate limiting or overloaded; asking again"
                        );
                        tokio::time::sleep(wait).await;
                    }
                    None => return Err(map_prompt_error(&settings.model, err)),
                }
            }
        }
    }
}

/// Resolves the `base_url` to pass to the OpenAI client builder — only
/// meaningful (and only ever set) for the `OpenAiCompatible` provider kind.
fn openai_base_url(settings: &AiSettings) -> Option<&str> {
    (settings.provider == AiProviderKind::OpenAiCompatible)
        .then_some(settings.base_url.as_deref())
        .flatten()
}

/// One step of a streamed answer: a piece of text, then the call's usage once it ends.
pub enum Streamed {
    Text(String),
    Finished(AiUsage),
}

/// Starts one completion against the configured provider and yields it as it is written.
/// Setup problems (no key, a refused address) fail here, before any text; a failure
/// mid-answer arrives as the stream's `Err`. It is written down for `call` when it ends, or when the stream is dropped.
pub async fn stream(
    settings: &AiSettings,
    req: AiRequest,
    call: &Call,
) -> Result<BoxStream<'static, Result<Streamed, AppError>>, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = output_cap(settings, u64::from(req.max_tokens)).await;
    let mut sent = Some(sent(settings, &req, call));
    let (preamble, history, prompt) = split_request(req);
    let model = completion_model(settings, api_key).await?;
    let charged = call.charged(settings).await;
    let agent = build_agent(model, &preamble, max_tokens);
    let model_name = settings.model.clone();
    let steps = agent.prompt(prompt).history(history).max_turns(1).stream();
    Ok(steps
        .filter_map(move |step| {
            let sent = match &step {
                Ok(MultiTurnStreamItem::FinalResponse(_)) | Err(_) => sent.take(),
                Ok(_) => None,
            };
            let step = step.map_err(|err| {
                (
                    failure(&err),
                    err.to_string(),
                    map_prompt_error(&model_name, err),
                )
            });
            async move {
                match step {
                    Ok(MultiTurnStreamItem::StreamAssistantItem(Item::Event(
                        StreamEvent::Text { text, .. },
                    ))) => Some(Ok(Streamed::Text(text))),
                    Ok(MultiTurnStreamItem::FinalResponse(response)) => {
                        let usage = usage_of(&response.usage, charged);
                        let last = response.completion_calls().last();
                        let outcome = ending(last.and_then(|step| step.finish_reason.as_ref()));
                        if let Some(sent) = sent {
                            sent.ended(outcome, &usage, &[]).await;
                        }
                        Some(Ok(Streamed::Finished(usage)))
                    }
                    Ok(_) => None,
                    Err((outcome, words, told)) => {
                        if let Some(sent) = sent {
                            sent.refused(outcome, &words).await;
                        }
                        Some(Err(told))
                    }
                }
            }
        })
        .boxed())
}

/// Runs one completion against the configured provider.
pub async fn complete(
    settings: &AiSettings,
    req: AiRequest,
    call: &Call,
) -> Result<Completed, AppError> {
    complete_with(settings, req, Vec::new(), call).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings_with_key(provider: AiProviderKind, api_key: Option<&str>) -> AiSettings {
        AiSettings {
            api_keys: ProviderKeys::one(provider, api_key.map(str::to_owned)),
            ..AiSettings::of(provider, "test-model")
        }
    }

    #[test]
    fn resolves_the_effective_api_key() {
        // All three scenarios live in one test — `cargo test` runs tests in
        // parallel threads by default, and this is the process-global
        // `ANTHROPIC_API_KEY` var, so splitting these across tests risks one
        // thread's `set_var` landing mid-assertion in another.
        unsafe { std::env::remove_var("ANTHROPIC_API_KEY") };

        let with_stored = settings_with_key(AiProviderKind::Anthropic, Some("stored-key"));
        assert_eq!(resolve_api_key(&with_stored).as_deref(), Some("stored-key"));

        let with_none = settings_with_key(AiProviderKind::Anthropic, None);
        assert_eq!(resolve_api_key(&with_none), None);

        unsafe { std::env::set_var("ANTHROPIC_API_KEY", "env-key") };
        assert_eq!(resolve_api_key(&with_stored).as_deref(), Some("env-key"));

        unsafe { std::env::remove_var("ANTHROPIC_API_KEY") };
    }

    #[tokio::test]
    async fn a_cap_leaves_room_to_think_before_a_short_answer() {
        // A live Gemini flash model spent 69 tokens thinking about "Say ok." and 64 ended in finish_reason=Length.
        let of = |provider| AiSettings::of(provider, "a-model");
        assert!(output_cap(&of(AiProviderKind::Gemini), 64).await > 4_000);
        assert!(output_cap(&of(AiProviderKind::Anthropic), 64).await > 4_000);
        assert_eq!(output_cap(&of(AiProviderKind::OpenAi), 64).await, 64);
    }

    #[test]
    fn a_routed_model_gets_room_only_when_it_thinks_and_never_more_than_it_may_write() {
        let model = |thinks, longest_answer| {
            Some(openrouter::Abilities {
                images: false,
                pdf: false,
                audio: false,
                tools: true,
                thinks,
                longest_answer,
            })
        };
        assert_eq!(routed_output_cap(model(false, Some(4_096)), 64), 64);
        assert_eq!(routed_output_cap(model(true, Some(8_192)), 64), 8_192);
        assert_eq!(routed_output_cap(model(true, None), 64), 8_256);
        assert_eq!(routed_output_cap(None, 64), 8_256);
    }

    #[test]
    fn a_spent_daily_quota_is_told_with_when_it_resets_and_not_as_json() {
        // The shape a free Gemini key answered with: hours in `retryDelay`, a long body.
        let raw = r#"status 429: { "error": { "message": "You exceeded your current quota.", "details": [] } }"#;
        let hours = std::time::Duration::from_secs(10_629);
        let told = rate_limit_sentence("a-model", Some(hours), raw);
        assert!(told.contains("about 3 hours"), "{told}");
        assert!(!told.contains('{'), "{told}");
        let unknown = rate_limit_sentence("a-model", None, raw);
        assert_eq!(
            unknown,
            "a-model rate-limited this request: You exceeded your current quota."
        );
    }

    #[test]
    fn a_limit_for_the_minute_is_told_with_the_seconds_left_and_no_address_to_read() {
        let raw = "You exceeded your current quota, please check your plan and billing details. https://example.com/limits";
        let told = rate_limit_sentence("a-model", Some(std::time::Duration::from_millis(848)), raw);
        assert!(told.ends_with("Try again in 1 s."), "{told}");
        assert!(!told.contains("billing"), "{told}");
    }

    #[test]
    fn a_provider_error_is_told_in_its_own_sentence_and_not_as_json() {
        let raw = r#"ProviderResponseError: status 400 Bad Request: { "error": { "code": 400, "message": "The model does not exist.", "status": "INVALID" } }"#;
        assert_eq!(provider_sentence(raw), "The model does not exist.");
        assert_eq!(provider_sentence("connection reset"), "connection reset");
        assert_eq!(provider_sentence("odd } text {"), "odd } text {");
    }

    #[test]
    fn splits_leading_system_messages_into_a_preamble_and_keeps_the_last_turn_as_the_prompt() {
        use crate::app::ports::AiMessage;

        let req = AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: "you are helpful".into(),
                },
                AiMessage {
                    role: Role::System,
                    content: "be concise".into(),
                },
                AiMessage {
                    role: Role::User,
                    content: "hi".into(),
                },
                AiMessage {
                    role: Role::Assistant,
                    content: "hello".into(),
                },
                AiMessage {
                    role: Role::User,
                    content: "how are you".into(),
                },
            ],
            max_tokens: 100,
        };

        let (preamble, history, prompt) = split_request(req);
        assert_eq!(preamble, "you are helpful\n\nbe concise");
        assert_eq!(history.len(), 2);
        assert_eq!(prompt, Message::user("how are you"));
    }
}
