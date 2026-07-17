//! Server-side error type. Maps to HTTP only at the web edge (see `api::error`).

use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("configuration error: {0}")]
    Config(String),

    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),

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

    /// Caller-supplied input the domain rejects. Maps to 4xx at the web edge, never 500.
    #[error("invalid input: {0}")]
    Validation(String),
}
