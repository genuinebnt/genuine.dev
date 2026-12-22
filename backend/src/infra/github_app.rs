//! The owner's GitHub App: its stored credentials, the token the site itself acts with, and
//! signing a reader in. The App needs one permission, Discussions, on one repository.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use jsonwebtoken::{Algorithm, EncodingKey, Header};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use time::OffsetDateTime;
use tokio::sync::Mutex;

use crate::app::ports::{DiscussionError, SiteSettingsRepository};
use crate::domain::{Person, RepoName};
use crate::error::AppError;
use crate::infra::secret_box;

const SETTINGS_KEY: &str = "github_app";

/// Installation tokens last an hour; a new one is asked for before that.
const TOKEN_LIFETIME: Duration = Duration::from_secs(50 * 60);

/// The App as Settings stored it. The secret and the key are sealed.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct StoredApp {
    #[serde(default)]
    pub client_id: String,
    client_secret: Option<String>,
    /// The last four characters of the client secret; a client never sees more.
    pub secret_hint: Option<String>,
    private_key: Option<String>,
}

/// What Settings sends. An absent secret or key keeps the saved one.
#[derive(Debug, Default, Deserialize)]
pub struct AppUpdate {
    pub client_id: String,
    #[serde(default)]
    pub client_secret: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
}

/// The App, ready to use. Never serialized.
pub struct AppCredentials {
    pub client_id: String,
    pub client_secret: String,
    pub private_key: String,
}

impl StoredApp {
    pub fn has_private_key(&self) -> bool {
        self.private_key.is_some()
    }

    pub fn apply(&self, update: AppUpdate) -> Result<Self, AppError> {
        let client_id = update.client_id.trim().to_owned();
        if client_id.len() > 100
            || !client_id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '.')
        {
            return Err(AppError::Validation(
                "the client ID is the short code on the App's page".to_owned(),
            ));
        }
        let mut next = self.clone();
        next.client_id = client_id;
        if let Some(secret) = given(update.client_secret) {
            next.secret_hint = Some(secret_box::hint(&secret));
            next.client_secret = Some(secret_box::seal(&secret)?);
        }
        if let Some(key) = given(update.private_key) {
            EncodingKey::from_rsa_pem(key.as_bytes()).map_err(|_| {
                AppError::Validation(
                    "that is not the App's private key: paste the whole .pem file".to_owned(),
                )
            })?;
            next.private_key = Some(secret_box::seal(&key)?);
        }
        Ok(next)
    }

    /// `None` until the client ID, secret and key are all saved.
    pub fn credentials(&self) -> Result<Option<AppCredentials>, AppError> {
        let (Some(secret), Some(key)) = (&self.client_secret, &self.private_key) else {
            return Ok(None);
        };
        if self.client_id.is_empty() {
            return Ok(None);
        }
        Ok(Some(AppCredentials {
            client_id: self.client_id.clone(),
            client_secret: secret_box::open(secret)?,
            private_key: secret_box::open(key)?,
        }))
    }
}

fn given(value: Option<String>) -> Option<String> {
    value
        .map(|text| text.trim().to_owned())
        .filter(|text| !text.is_empty())
}

pub async fn load_app(settings: &impl SiteSettingsRepository) -> Result<StoredApp, AppError> {
    Ok(settings
        .get(SETTINGS_KEY)
        .await?
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

pub async fn save_app(
    settings: &impl SiteSettingsRepository,
    app: &StoredApp,
) -> Result<(), AppError> {
    let value = serde_json::to_value(app)
        .map_err(|err| AppError::Config(format!("encode the GitHub App settings: {err}")))?;
    settings.put(SETTINGS_KEY, &value).await
}

/// What a reader's sign-in gave the site.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReaderGrant {
    pub access_token: String,
    /// Unix seconds; `None` when the App's tokens do not expire.
    pub expires_at: Option<i64>,
    pub refresh_token: Option<String>,
}

/// The connection to GitHub, shared by every request.
pub struct Github {
    http: reqwest::Client,
    api_url: String,
    web_url: String,
    installation_tokens: Mutex<HashMap<String, (String, Instant)>>,
}

impl Github {
    /// `api_url` and `web_url` are GitHub's, unless the server is pointed elsewhere.
    pub fn new(api_url: String, web_url: String) -> Result<Self, AppError> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .user_agent(format!(
                "genuine.dev comments (+{})",
                crate::config::site_url()
            ))
            .build()
            .map_err(|err| AppError::Config(format!("github http client: {err}")))?;
        Ok(Self {
            http,
            api_url: api_url.trim_end_matches('/').to_owned(),
            web_url: web_url.trim_end_matches('/').to_owned(),
            installation_tokens: Mutex::new(HashMap::new()),
        })
    }

    /// Where a reader is sent to sign in.
    pub fn sign_in_url(&self, client_id: &str, state: &str) -> String {
        format!(
            "{}/login/oauth/authorize?client_id={client_id}&state={state}",
            self.web_url
        )
    }

    pub async fn exchange_code(
        &self,
        app: &AppCredentials,
        code: &str,
    ) -> Result<ReaderGrant, DiscussionError> {
        self.grant(json!({
            "client_id": app.client_id, "client_secret": app.client_secret, "code": code,
        }))
        .await
    }

    pub async fn refresh(
        &self,
        app: &AppCredentials,
        refresh_token: &str,
    ) -> Result<ReaderGrant, DiscussionError> {
        self.grant(json!({
            "client_id": app.client_id, "client_secret": app.client_secret,
            "grant_type": "refresh_token", "refresh_token": refresh_token,
        }))
        .await
    }

    async fn grant(&self, body: Value) -> Result<ReaderGrant, DiscussionError> {
        #[derive(Deserialize)]
        struct Answer {
            access_token: Option<String>,
            expires_in: Option<i64>,
            refresh_token: Option<String>,
            error: Option<String>,
        }
        let answer: Answer = self
            .http
            .post(format!("{}/login/oauth/access_token", self.web_url))
            .header("Accept", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(unreachable)?
            .json()
            .await
            .map_err(unreachable)?;
        let Some(access_token) = answer.access_token else {
            tracing::warn!("github sign-in refused: {:?}", answer.error);
            return Err(DiscussionError::SignedOut);
        };
        Ok(ReaderGrant {
            access_token,
            expires_at: answer
                .expires_in
                .map(|seconds| OffsetDateTime::now_utc().unix_timestamp() + seconds),
            refresh_token: answer.refresh_token,
        })
    }

    /// Who a reader's token belongs to.
    pub async fn viewer(&self, token: &str) -> Result<Person, DiscussionError> {
        #[derive(Deserialize)]
        struct User {
            login: String,
            html_url: String,
        }
        let response = self
            .rest(self.http.get(format!("{}/user", self.api_url)), token)
            .await?;
        if !response.status().is_success() {
            return Err(DiscussionError::SignedOut);
        }
        let user: User = response.json().await.map_err(unreachable)?;
        Ok(Person {
            login: user.login,
            url: user.html_url,
        })
    }

    /// The site's own token for `repo`, as the App installed on it.
    pub async fn installation_token(
        &self,
        app: &AppCredentials,
        repo: &RepoName,
    ) -> Result<String, DiscussionError> {
        let cached_as = format!("{}:{repo}", app.client_id);
        let mut tokens = self.installation_tokens.lock().await;
        if let Some((token, made)) = tokens.get(&cached_as)
            && made.elapsed() < TOKEN_LIFETIME
        {
            return Ok(token.clone());
        }
        let jwt = app_jwt(app, OffsetDateTime::now_utc().unix_timestamp())?;

        #[derive(Deserialize)]
        struct Installation {
            id: u64,
        }
        let found = self
            .rest(
                self.http.get(format!(
                    "{}/repos/{}/{}/installation",
                    self.api_url,
                    repo.owner(),
                    repo.name()
                )),
                &jwt,
            )
            .await?;
        let installation: Installation = match found.status().as_u16() {
            200 => found.json().await.map_err(unreachable)?,
            401 => {
                return Err(DiscussionError::Refused(
                    "GitHub refused the App: check the client ID and private key".to_owned(),
                ));
            }
            _ => {
                return Err(DiscussionError::Refused(format!(
                    "the GitHub App is not installed on {repo}"
                )));
            }
        };

        #[derive(Deserialize)]
        struct Token {
            token: String,
        }
        let made = self
            .rest(
                self.http.post(format!(
                    "{}/app/installations/{}/access_tokens",
                    self.api_url, installation.id
                )),
                &jwt,
            )
            .await?;
        if !made.status().is_success() {
            return Err(DiscussionError::Refused(
                "GitHub would not give the App a token".to_owned(),
            ));
        }
        let token: Token = made.json().await.map_err(unreachable)?;
        tokens.insert(cached_as, (token.token.clone(), Instant::now()));
        Ok(token.token)
    }

    async fn rest(
        &self,
        request: reqwest::RequestBuilder,
        token: &str,
    ) -> Result<reqwest::Response, DiscussionError> {
        request
            .bearer_auth(token)
            .header("Accept", "application/vnd.github+json")
            .header("X-GitHub-Api-Version", "2022-11-28")
            .send()
            .await
            .map_err(unreachable)
    }

    /// One GraphQL call. A token GitHub no longer accepts reads as signed out.
    pub async fn graphql(
        &self,
        token: &str,
        query: &str,
        variables: Value,
    ) -> Result<Value, DiscussionError> {
        let response = self
            .http
            .post(format!("{}/graphql", self.api_url))
            .bearer_auth(token)
            .json(&json!({ "query": query, "variables": variables }))
            .send()
            .await
            .map_err(unreachable)?;
        if response.status().as_u16() == 401 {
            return Err(DiscussionError::SignedOut);
        }
        if !response.status().is_success() {
            tracing::warn!("github graphql answered {}", response.status());
            return Err(DiscussionError::Unreachable);
        }
        let mut answer: Value = response.json().await.map_err(unreachable)?;
        if let Some(error) = answer["errors"].get(0) {
            if error["type"] == "NOT_FOUND" {
                return Err(DiscussionError::ThreadGone);
            }
            let message = error["message"].as_str().unwrap_or("refused");
            tracing::warn!("github graphql: {message}");
            return Err(DiscussionError::Refused(format!("GitHub: {message}")));
        }
        Ok(answer["data"].take())
    }
}

fn unreachable(err: reqwest::Error) -> DiscussionError {
    tracing::warn!("github: {err}");
    DiscussionError::Unreachable
}

/// The short-lived proof that a request comes from the App, signed with its private key.
fn app_jwt(app: &AppCredentials, now: i64) -> Result<String, AppError> {
    #[derive(Serialize)]
    struct Claims<'a> {
        iat: i64,
        exp: i64,
        iss: &'a str,
    }
    let key = EncodingKey::from_rsa_pem(app.private_key.as_bytes())
        .map_err(|err| AppError::Config(format!("the GitHub App key is unreadable: {err}")))?;
    // Backdated a minute, as GitHub advises, so a clock running ahead is not refused.
    let claims = Claims {
        iat: now - 60,
        exp: now + 9 * 60,
        iss: &app.client_id,
    };
    jsonwebtoken::encode(&Header::new(Algorithm::RS256), &claims, &key)
        .map_err(|err| AppError::Config(format!("could not sign for the GitHub App: {err}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saving_without_a_secret_keeps_the_saved_one_and_never_stores_it_in_the_clear() {
        let first = StoredApp::default()
            .apply(AppUpdate {
                client_id: "Iv23liAbc".to_owned(),
                client_secret: Some("secret-value-9f2c".to_owned()),
                private_key: None,
            })
            .unwrap();

        let second = first
            .apply(AppUpdate {
                client_id: "Iv23liAbc".to_owned(),
                client_secret: Some("  ".to_owned()),
                private_key: None,
            })
            .unwrap();

        assert_eq!(second.secret_hint.as_deref(), Some("9f2c"));
        let stored = serde_json::to_string(&second).unwrap();
        assert!(!stored.contains("secret-value"));
        assert!(
            second.credentials().unwrap().is_none(),
            "there is no key yet"
        );
    }

    #[test]
    fn refuses_a_key_that_is_not_an_rsa_private_key() {
        let refused = StoredApp::default().apply(AppUpdate {
            client_id: "Iv23liAbc".to_owned(),
            client_secret: None,
            private_key: Some("not a key".to_owned()),
        });
        assert!(refused.is_err());
    }
}
