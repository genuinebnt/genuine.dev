//! Server-side error type. Maps to HTTP only at the web edge (see `api::error`).

use thiserror::Error;

use crate::domain::DomainError;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("configuration error: {0}")]
    Config(String),

    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),

    /// One of the assistant's stores (`infra::agent::stores`) could not be read or written.
    #[error(transparent)]
    Store(#[from] agent_ports::stores::StoreFailed),

    #[error("migration error: {0}")]
    Migrate(#[from] sqlx::migrate::MigrateError),

    #[error("io error: {0}")]
    Io(#[from] std::io::Error),

    #[error("mail error: {0}")]
    Mail(String),

    /// An `AiProvider` call failed — bad/missing key, network failure, or a
    /// response shape the client didn't expect. Not the caller's fault, so it
    /// maps to a distinct status at the web edge rather than a generic 500.
    #[error("AI provider error: {0}")]
    Ai(String),

    /// The owner switched this AI feature off, or the month's spend reached the cap.
    /// Nothing was sent to the provider.
    #[error("AI paused: {0}")]
    AiPaused(String),

    /// The `AiProvider` itself rate-limited this request (HTTP 429). Kept
    /// distinct from `Ai` so the web edge can pass through a real 429 instead
    /// of a generic failure — the caller's own key is fine, it just needs to
    /// wait, and that's a different instruction than "check your API key."
    #[error("AI provider rate-limited this request: {0}")]
    AiRateLimited(String),

    /// A save was made on top of a version of the document that is no longer the stored one:
    /// it was saved from somewhere else since the editor loaded it. `current` is what is stored now.
    #[error("the document was saved elsewhere since it was opened")]
    EditedElsewhere {
        current: crate::domain::DocumentVersion,
    },

    /// The server has too much of this kind of work already, or lost it half-way: asking again later may work.
    #[error("{0}")]
    Busy(String),

    /// Caller-supplied input the domain rejects. Maps to 4xx at the web edge, never 500.
    #[error("invalid input: {0}")]
    Validation(String),
}

impl AppError {
    /// What went wrong, for a page that already says what it was about: the message without its category in front.
    pub fn reason(&self) -> String {
        match self {
            Self::Validation(message) => message.clone(),
            other => other.to_string(),
        }
    }
}

/// `domain` has no `sqlx`/IO dependency of its own (see `DomainError`'s own
/// doc comment) — this is the one place that dependency gets introduced,
/// at the boundary where `app`/`infra` propagate a domain validation
/// failure via `?` into the shared error type.
impl From<DomainError> for AppError {
    fn from(err: DomainError) -> Self {
        match err {
            DomainError::Validation(message) => AppError::Validation(message),
        }
    }
}
