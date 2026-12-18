//! What a failed model call means to the harness: whether to retry, wait, ask the owner to fix the key, or give up.

use std::time::SystemTime;

use agent_core::ErrorClass;
use agent_ports::ModelError;
use rig_core::{ErrorKind, ErrorReport, ProviderError};

/// Classifies a provider failure.
pub fn classify(error: &ProviderError) -> ModelError {
    let report = ErrorReport::from(error);
    let status = report.http_status;
    let retry_after_ms = report
        .retry_after(SystemTime::now())
        .and_then(|wait| u64::try_from(wait.as_millis()).ok());

    let class = if report.refusal {
        ErrorClass::Refused
    } else if matches!(error, ProviderError::InvalidAuthentication(_))
        || matches!(status, Some(401 | 403))
    {
        ErrorClass::Auth
    } else if status == Some(429) {
        ErrorClass::RateLimited
    } else if report.is_context_overflow() {
        ErrorClass::ContextTooLong
    } else if report.retryable || matches!(report.kind, ErrorKind::Http) {
        ErrorClass::Transient
    } else {
        ErrorClass::Unknown
    };
    ModelError {
        class,
        retry_after_ms,
        message: report.message,
    }
}
