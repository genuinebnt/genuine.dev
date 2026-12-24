//! What a model takes in besides text: pictures, PDFs, speech. OpenRouter is asked; for the others it is read from
//! rig's model catalogue, and a model that does not list (a new or self-hosted one) goes by what its provider's models usually
//! take.

use agent_model_rig::Reads;
use rig_core::catalog::{Catalog, Modalities};

use super::openrouter;
use crate::domain::{AiProviderKind, AiSettings};

/// What one model takes in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Senses {
    pub reads: Reads,
    pub hears: bool,
}

/// What the main model of `settings` takes in.
pub async fn of(settings: &AiSettings) -> Senses {
    let model = settings.model.trim().trim_start_matches("models/");
    if settings.provider == AiProviderKind::OpenRouter
        && let Some(told) = openrouter::abilities(model).await
    {
        return as_told(told);
    }
    let input = listed(settings.provider, model);
    let (images, pdf, audio) = match input {
        Some(input) => (input.image, input.pdf, input.audio),
        None => match settings.provider {
            AiProviderKind::Gemini => (true, true, true),
            AiProviderKind::Anthropic => (true, true, false),
            AiProviderKind::OpenAi => (true, false, false),
            AiProviderKind::OpenRouter | AiProviderKind::OpenAiCompatible => (false, false, false),
        },
    };
    Senses {
        reads: Reads { images, pdf },
        // OpenAI hears with a separate speech model on the same key, whichever model answers.
        hears: match settings.provider {
            AiProviderKind::OpenAi => true,
            AiProviderKind::Gemini | AiProviderKind::OpenRouter => audio,
            AiProviderKind::Anthropic | AiProviderKind::OpenAiCompatible => false,
        },
    }
}

/// OpenRouter says of each model what it takes in.
fn as_told(told: openrouter::Abilities) -> Senses {
    Senses {
        reads: Reads {
            images: told.images,
            pdf: told.pdf,
        },
        hears: told.audio,
    }
}

fn listed(provider: AiProviderKind, model: &str) -> Option<Modalities> {
    let catalog = Catalog::builtin();
    let vendor = match provider {
        AiProviderKind::Anthropic => "anthropic",
        AiProviderKind::OpenAi => "openai",
        AiProviderKind::Gemini => "gcp.gemini",
        AiProviderKind::OpenRouter => "openrouter",
        // Any host can serve a known model, so its id is looked for wherever it is listed.
        AiProviderKind::OpenAiCompatible => {
            return catalog
                .iter()
                .find(|spec| spec.id == model)
                .map(|spec| spec.input);
        }
    };
    catalog
        .resolve(&format!("{vendor}/{model}"))
        .ok()
        .map(|found| found.spec.input)
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn senses(provider: AiProviderKind, model: &str) -> Senses {
        of(&AiSettings::of(provider, model)).await
    }

    #[tokio::test]
    async fn a_listed_model_goes_by_the_catalogue() {
        let claude = senses(AiProviderKind::Anthropic, "claude-sonnet-5").await;
        assert!(claude.reads.images && claude.reads.pdf && !claude.hears);
        assert!(
            !senses(AiProviderKind::OpenAi, "gpt-5.3-codex-spark")
                .await
                .reads
                .images
        );
    }

    #[tokio::test]
    async fn a_model_nobody_lists_goes_by_its_provider() {
        let gemini = senses(AiProviderKind::Gemini, "models/gemini-of-tomorrow").await;
        assert!(gemini.reads.images && gemini.reads.pdf && gemini.hears);
        let own = senses(AiProviderKind::OpenAiCompatible, "my-own-model").await;
        assert!(!own.reads.images && !own.hears);
    }
}
