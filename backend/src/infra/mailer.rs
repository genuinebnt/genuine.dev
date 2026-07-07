//! Mailer. `AppMailer::from_env()` returns a real SMTP sender when the `SMTP_*`
//! env vars are set, otherwise a `Log` variant that just logs the email (dev
//! default) so the newsletter flow works without a provider during development.

use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

use crate::app::ports::Mailer;
use crate::error::AppError;

/// Dev logger — logs instead of sending. Kept for tests and explicit use.
pub struct LogMailer;

impl Mailer for LogMailer {
    async fn send(&self, to: &str, subject: &str, body: &str) -> Result<(), AppError> {
        tracing::info!("[email] to={to} subject={subject:?}\n{body}");
        Ok(())
    }
}

/// Runtime-selected mailer: real SMTP in production, logging in development.
#[derive(Clone)]
pub enum AppMailer {
    Log,
    Smtp(SmtpSettings),
}

#[derive(Clone)]
pub struct SmtpSettings {
    host: String,
    port: u16,
    username: String,
    password: String,
    from: String,
}

impl AppMailer {
    /// SMTP when `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `MAIL_FROM`
    /// are all set (port defaults to 587 / STARTTLS); otherwise the log mailer.
    pub fn from_env() -> Self {
        let var = |key: &str| std::env::var(key).ok().filter(|value| !value.is_empty());
        match (
            var("SMTP_HOST"),
            var("SMTP_USERNAME"),
            var("SMTP_PASSWORD"),
            var("MAIL_FROM"),
        ) {
            (Some(host), Some(username), Some(password), Some(from)) => {
                let port = var("SMTP_PORT")
                    .and_then(|value| value.parse().ok())
                    .unwrap_or(587);
                AppMailer::Smtp(SmtpSettings {
                    host,
                    port,
                    username,
                    password,
                    from,
                })
            }
            _ => AppMailer::Log,
        }
    }
}

impl Mailer for AppMailer {
    async fn send(&self, to: &str, subject: &str, body: &str) -> Result<(), AppError> {
        match self {
            AppMailer::Log => LogMailer.send(to, subject, body).await,
            AppMailer::Smtp(settings) => settings.send(to, subject, body).await,
        }
    }
}

impl SmtpSettings {
    async fn send(&self, to: &str, subject: &str, body: &str) -> Result<(), AppError> {
        let email = Message::builder()
            .from(self.from.parse().map_err(|_| {
                AppError::Mail(format!("invalid MAIL_FROM address '{}'", self.from))
            })?)
            .to(to
                .parse()
                .map_err(|_| AppError::Mail(format!("invalid recipient '{to}'")))?)
            .subject(subject)
            .body(body.to_owned())
            .map_err(|e| AppError::Mail(e.to_string()))?;

        let transport = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&self.host)
            .map_err(|e| AppError::Mail(e.to_string()))?
            .port(self.port)
            .credentials(Credentials::new(
                self.username.clone(),
                self.password.clone(),
            ))
            .build();

        transport
            .send(email)
            .await
            .map_err(|e| AppError::Mail(e.to_string()))?;
        Ok(())
    }
}
