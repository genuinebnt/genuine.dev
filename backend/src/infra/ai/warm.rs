//! Opens the connection to the provider while the owner is still typing (docs/AGENT-PLAN.md §8), so the first request of a
//! question does not wait for the name lookup and the TLS handshake.
//!
//! What is sent is a bare `HEAD` for the front page of the provider's host: no key, no words, nothing it can bill. It goes
//! through the client the model calls use, whose pool keeps the connection for a minute and a half.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use rig_core::http_client::{HttpClientExt, Request};
use url::Url;

use crate::domain::{AiProviderKind, AiSettings};

/// Asked again within this time, the connection is taken to be open still: a little under the pool's idle time.
const STAYS_OPEN: Duration = Duration::from_secs(75);

/// A provider that takes longer than this to say hello is left to the real request.
const PATIENCE: Duration = Duration::from_secs(5);

/// When a connection was last opened ahead, and to whom.
#[derive(Debug, Default)]
pub struct EarlyConnection {
    last: Mutex<Option<(String, Instant)>>,
}

impl EarlyConnection {
    /// Opens a connection to the provider of `settings` unless one was opened a moment ago. Failing is no news: the
    /// question itself opens one, and says what is wrong if that fails too.
    pub async fn open(&self, settings: &AiSettings) {
        let Some(origin) = origin_of(settings) else {
            return;
        };
        if !self.is_due(&origin, Instant::now()) {
            return;
        }
        if settings.provider == AiProviderKind::OpenAiCompatible
            && super::validate_resolved_base_url(&origin).await.is_err()
        {
            return;
        }
        reach(&origin).await;
    }

    /// Whether to go ahead, counting this time as done: two tabs that ask together open one connection.
    fn is_due(&self, origin: &str, now: Instant) -> bool {
        let mut last = self.last.lock().unwrap_or_else(PoisonError::into_inner);
        let open = last
            .as_ref()
            .is_some_and(|(to, at)| to == origin && now - *at < STAYS_OPEN);
        if !open {
            *last = Some((origin.to_owned(), now));
        }
        !open
    }
}

fn origin_of(settings: &AiSettings) -> Option<String> {
    let address = match settings.provider {
        AiProviderKind::Anthropic => "https://api.anthropic.com",
        AiProviderKind::OpenAi => "https://api.openai.com",
        AiProviderKind::Gemini => "https://generativelanguage.googleapis.com",
        AiProviderKind::OpenRouter => super::openrouter::ADDRESS,
        AiProviderKind::OpenAiCompatible => super::openai_base_url(settings)?,
    };
    let origin = Url::parse(address).ok()?.origin();
    origin.is_tuple().then(|| origin.ascii_serialization())
}

async fn reach(origin: &str) {
    let Ok(request) = Request::head(origin).body(Default::default()) else {
        return;
    };
    // Whatever it answers, the connection is open.
    let _ = tokio::time::timeout(PATIENCE, rig_reqwest::shared().send(request)).await;
}

#[cfg(test)]
mod tests {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    use super::*;

    #[tokio::test]
    async fn the_request_that_follows_goes_over_the_connection_opened_ahead() {
        let server = TcpListener::bind("127.0.0.1:0").await.expect("binds");
        let origin = format!("http://{}", server.local_addr().expect("address"));
        let answering = tokio::spawn(async move {
            let (mut connection, _) = server.accept().await.expect("one connection");
            let mut asked = Vec::new();
            for _ in 0..2 {
                let mut bytes = [0; 2_048];
                let read = connection.read(&mut bytes).await.expect("a request");
                asked.push(String::from_utf8_lossy(&bytes[..read]).into_owned());
                connection
                    .write_all(b"HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\n\r\n")
                    .await
                    .expect("answers");
            }
            asked
        });

        reach(&origin).await;
        let question = Request::post(format!("{origin}/v1/messages"))
            .body("hello".into())
            .expect("a request");
        let _ = rig_reqwest::shared().send(question).await;

        let asked = tokio::time::timeout(Duration::from_secs(5), answering)
            .await
            .expect("both came over the first connection")
            .expect("joins");
        assert!(asked[0].starts_with("HEAD / "), "{asked:?}");
        assert!(asked[1].starts_with("POST /v1/messages "), "{asked:?}");
    }

    #[test]
    fn a_connection_is_opened_once_until_the_pool_would_have_closed_it() {
        let early = EarlyConnection::default();
        let now = Instant::now();
        assert!(early.is_due("https://one.example", now));
        assert!(!early.is_due("https://one.example", now));
        assert!(early.is_due("https://other.example", now));
        assert!(early.is_due("https://other.example", now + STAYS_OPEN));
    }
}
