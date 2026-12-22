//! Newsletter: JSON subscribe, follow-a-series, confirm and unsubscribe. The pages
//! emails link to are frontend routes that call these.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::analytics::IssueOut;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::api::site_blob;
use crate::app::ports::{
    AnalyticsRepository, ConfirmOutcome, Email, FollowOutcome, Mailer, SubscriberRepository,
};
use crate::domain::{DigestCadence, DigestNote, DigestSettings, post_path};
use crate::infra::analytics_live::{LiveEvent, LiveHub};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::email_templates::{self, AlsoNew, RenderedEmail, Scheme};
use crate::infra::mailer::{AppMailer, test_recipient};
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::popular::best_posts;
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::subscribers::PgSubscriberRepository;
use crate::infra::{digest, newsletter, outbox};

#[derive(Deserialize)]
pub struct SubscribeReq {
    email: String,
    /// Honeypot — hidden in the UI, so a non-empty value means a bot.
    #[serde(default)]
    website: String,
    /// Wants the digest in place of one email per post; ignored while no digest is offered.
    #[serde(default)]
    digest: bool,
}

/// Where a subscribe request left the address.
#[derive(Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum SubscribeOut {
    /// A confirmation link was queued (again, if the address was already pending).
    CheckEmail,
    AlreadySubscribed,
}

/// The checks every list sign-up shares. `None` means a bot filled the honeypot: answer
/// as if it worked, so the trap isn't revealed.
fn screen_signup(
    limiter: &RateLimiter,
    headers: &HeaderMap,
    email: &str,
    honeypot: &str,
) -> Result<Option<String>, ApiError> {
    if !honeypot.trim().is_empty() {
        return Ok(None);
    }
    // One budget for subscribing and following: both send the same confirmation mail.
    limiter
        .check(
            &format!("subscribe:{}", client_ip(headers)),
            5,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let email = email.trim().to_lowercase();
    if !email.contains('@') || email.len() < 3 {
        return Err(ApiError::BadRequest("enter a valid email".to_owned()));
    }
    Ok(Some(email))
}

pub async fn subscribe(
    State(settings): State<SharedSiteSettingsRepo>,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<SubscribeReq>,
) -> Result<Json<SubscribeOut>, ApiError> {
    site_blob::require_feature(&settings, |features| features.newsletter).await?;
    let Some(email) = screen_signup(&limiter, &headers, &body.email, &body.website)? else {
        return Ok(Json(SubscribeOut::CheckEmail));
    };
    // subscribe() writes the row and the confirmation email's outbox entry in
    // one transaction; the outbox worker delivers it. Nothing is sent from the
    // request path any more, so a slow or refused mail server no longer blocks
    // this response or strands the subscriber.
    let subscribers = PgSubscriberRepository::new(pool.clone());
    let (token, already) = subscribers.subscribe(&email).await?;
    // Only for a new sign-up: the token of a confirmed address is the owner's, and a stranger
    // typing that address must not be able to change what they receive.
    if body.digest && !already && digest::load_settings(&pool).await?.enabled {
        subscribers.set_digest(&token, true).await?;
    }
    Ok(Json(if already {
        SubscribeOut::AlreadySubscribed
    } else {
        SubscribeOut::CheckEmail
    }))
}

/// What the sign-up form can offer: the digest and how often, or nothing when it's off.
#[derive(Serialize)]
pub struct Options {
    digest: Option<DigestCadence>,
}

pub async fn options(State(pool): State<PgPool>) -> Result<Json<Options>, ApiError> {
    let settings = digest::load_settings(&pool).await?;
    Ok(Json(Options {
        digest: settings.enabled.then_some(settings.cadence),
    }))
}

/// "Weekly digest instead" and "Every post as it's published", from an email's footer:
/// switches how this subscriber is mailed. Called by the page the email links to, on the
/// reader's click, for the same mail-scanner reason as `confirm`.
pub async fn set_digest(
    State(pool): State<PgPool>,
    Path((token, mode)): Path<(String, String)>,
) -> Result<StatusCode, ApiError> {
    let on = match mode.as_str() {
        "on" => true,
        "off" => false,
        _ => return Err(ApiError::BadRequest("unknown digest choice".to_owned())),
    };
    if on && !digest::load_settings(&pool).await?.enabled {
        return Err(ApiError::BadRequest(
            "there is no digest to switch to".to_owned(),
        ));
    }
    if PgSubscriberRepository::new(pool)
        .set_digest(&token, on)
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Deserialize)]
pub struct FollowReq {
    email: String,
    /// The series' slug.
    series: String,
    #[serde(default)]
    website: String,
}

#[derive(Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum FollowOut {
    CheckEmail,
    Following,
}

/// Follow one series: an email for each new part, nothing else.
pub async fn follow(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<FollowReq>,
) -> Result<Json<FollowOut>, ApiError> {
    let Some(email) = screen_signup(&limiter, &headers, &body.email, &body.website)? else {
        return Ok(Json(FollowOut::CheckEmail));
    };
    match PgSubscriberRepository::new(pool)
        .follow(&email, body.series.trim())
        .await?
    {
        FollowOutcome::CheckEmail => Ok(Json(FollowOut::CheckEmail)),
        FollowOutcome::Following => Ok(Json(FollowOut::Following)),
        FollowOutcome::UnknownSeries => Err(ApiError::NotFound),
    }
}

/// What a confirmation link led to, for the page that asked.
#[derive(Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum ConfirmOut {
    Confirmed,
    /// Carries the address so the page can offer to send a fresh link.
    Expired {
        email: String,
    },
    Unknown,
}

/// Called by the frontend page the confirmation email links to, on the reader's
/// click rather than on load, so a mail scanner opening the link confirms nothing.
pub async fn confirm(
    State(pool): State<PgPool>,
    State(live): State<LiveHub>,
    State(hub): State<NotificationHub>,
    Path(token): Path<String>,
) -> Result<Json<ConfirmOut>, ApiError> {
    Ok(Json(
        match PgSubscriberRepository::new(pool.clone())
            .confirm(&token)
            .await?
        {
            ConfirmOutcome::Confirmed { newly } => {
                if newly {
                    live.emit(LiveEvent::Subscribed);
                    announce_subscriber(pool, &hub).await;
                }
                ConfirmOut::Confirmed
            }
            ConfirmOutcome::Expired { email } => ConfirmOut::Expired { email },
            ConfirmOutcome::Unknown => ConfirmOut::Unknown,
        },
    ))
}

/// Tells the owner a reader confirmed. The address is not in the message: the tray and a routed email are
/// read in more places than the subscriber list is.
async fn announce_subscriber(pool: PgPool, hub: &NotificationHub) {
    let notified = insert_notification(
        &PgNotificationRepository::new(pool),
        hub,
        "new_subscriber",
        "A new subscriber confirmed",
        "Someone confirmed their address for the newsletter",
        Some("/admin/settings/newsletter"),
        None,
    )
    .await;
    if let Err(err) = notified {
        tracing::warn!("could not record the new subscriber notification: {err}");
    }
}

pub async fn unsubscribe(
    State(pool): State<PgPool>,
    Path(token): Path<String>,
) -> Result<StatusCode, ApiError> {
    if PgSubscriberRepository::new(pool)
        .unsubscribe(&token)
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// The "<Topic> posts only" choice: narrows a subscription to one topic, or back to
/// every post with `all`. Called by the page the email links to, on the reader's
/// click, for the same mail-scanner reason as `confirm`.
pub async fn set_topics(
    State(pool): State<PgPool>,
    Path((token, topic)): Path<(String, String)>,
) -> Result<StatusCode, ApiError> {
    let valid = !topic.is_empty()
        && topic.len() <= 40
        && topic
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if !valid {
        return Err(ApiError::BadRequest("unknown topic".to_owned()));
    }
    let only = (topic != "all").then_some(topic.as_str());
    if PgSubscriberRepository::new(pool)
        .set_topics(&token, only)
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Serialize)]
pub struct StatsOut {
    confirmed: i64,
    pending: i64,
    last_issue: Option<IssueOut>,
}

/// The list at a glance, for the Settings rail, the Newsletter section and the
/// Library's Newsletter panel.
pub async fn stats(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<StatsOut>, ApiError> {
    let subscribers = PgSubscriberRepository::new(pool.clone());
    let analytics = PgAnalyticsRepository::new(pool);
    let (confirmed, pending, last_issue) = tokio::try_join!(
        subscribers.count_confirmed(),
        subscribers.count_pending(),
        analytics.last_newsletter_issue(),
    )?;
    Ok(Json(StatsOut {
        confirmed,
        pending,
        last_issue: last_issue.map(IssueOut::from),
    }))
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Template {
    NewPost,
    Confirm,
    Welcome,
    Digest,
}

#[derive(Deserialize)]
pub struct TemplateQuery {
    template: Template,
}

/// A rendering for the Settings preview: one per scheme, since the preview shows a
/// light and a dark mail client side by side.
#[derive(Serialize)]
pub struct Preview {
    subject: String,
    preheader: String,
    light: String,
    dark: String,
    /// Where "Send test" goes, or `None` when it can't send.
    test_to: Option<String>,
}

/// Placeholder recipient shown in previews; never sent to.
const SAMPLE_ADDRESS: &str = "you@example.com";
/// Previews and tests carry a token no subscriber has, so their links lead nowhere.
const SAMPLE_TOKEN: &str = "preview";

async fn render(
    pool: &PgPool,
    template: Template,
    scheme: Scheme,
) -> Result<RenderedEmail, ApiError> {
    let site = newsletter::site(pool).await?;
    match template {
        Template::Confirm => Ok(email_templates::confirm(
            &site,
            SAMPLE_ADDRESS,
            SAMPLE_TOKEN,
            scheme,
        )),
        Template::Welcome => {
            let posts = best_posts(pool, 3)
                .await?
                .into_iter()
                .map(|post| AlsoNew {
                    path: post_path(&post.slug),
                    title: post.title,
                    topic: post.topic,
                })
                .collect::<Vec<_>>();
            if posts.is_empty() {
                return Err(ApiError::BadRequest(
                    "publish a post to preview this email".to_owned(),
                ));
            }
            Ok(email_templates::welcome(
                &site,
                &posts,
                SAMPLE_TOKEN,
                scheme,
            ))
        }
        Template::Digest => {
            let cadence = digest::load_settings(pool).await?.cadence;
            let mail = digest::preview_mail(pool, cadence, OffsetDateTime::now_utc())
                .await?
                .ok_or_else(|| {
                    ApiError::BadRequest("publish a post to preview this email".to_owned())
                })?;
            Ok(email_templates::digest(&site, &mail, SAMPLE_TOKEN, scheme))
        }
        Template::NewPost => {
            let post = match newsletter::latest_post_slug(pool).await? {
                Some(slug) => newsletter::post_mail(pool, &slug).await?,
                None => None,
            }
            .ok_or_else(|| {
                ApiError::BadRequest("publish a post to preview this email".to_owned())
            })?;
            Ok(email_templates::new_post(
                &site,
                &post,
                SAMPLE_TOKEN,
                scheme,
            ))
        }
    }
}

/// The email a template sends, rendered with the latest post, in both schemes.
pub async fn preview(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<TemplateQuery>,
) -> Result<Json<Preview>, ApiError> {
    let light = render(&pool, query.template, Scheme::Light).await?;
    let dark = render(&pool, query.template, Scheme::Dark).await?;
    Ok(Json(Preview {
        subject: light.subject,
        preheader: light.preheader,
        light: light.html,
        dark: dark.html,
        test_to: test_recipient(),
    }))
}

/// Sends a template, exactly as subscribers get it, to the owner's own address.
pub async fn send_test(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(query): Json<TemplateQuery>,
) -> Result<Json<Value>, ApiError> {
    let to = test_recipient()
        .ok_or_else(|| ApiError::BadRequest("set MAIL_FROM to send a test".to_owned()))?;
    let rendered = render(&pool, query.template, Scheme::Auto).await?;
    let email = Email {
        to: to.clone(),
        subject: format!("[Test] {}", rendered.subject),
        text: rendered.text,
        html: Some(rendered.html),
        unsubscribe_url: None,
    };
    AppMailer::from_env().send(&email).await?;
    Ok(Json(json!({ "sent_to": to })))
}

/// An email that was given up on.
#[derive(Serialize)]
pub struct FailedEmailOut {
    id: Uuid,
    /// The outbox event, such as `newsletter.new_post`.
    kind: String,
    about: Option<String>,
    to: Option<String>,
    reason: Option<String>,
    #[serde(with = "time::serde::rfc3339")]
    queued_at: OffsetDateTime,
}

#[derive(Deserialize)]
pub struct AudienceReq {
    slugs: Vec<String>,
}

/// Who publishing these documents would email, asked before the owner publishes from the Library or the Calendar.
pub async fn audience(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<AudienceReq>,
) -> Result<Json<newsletter::Audience>, ApiError> {
    Ok(Json(newsletter::audience(&pool, &req.slugs).await?))
}

pub async fn failed_emails(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<FailedEmailOut>>, ApiError> {
    Ok(Json(
        outbox::failed(&pool)
            .await?
            .into_iter()
            .map(|email| FailedEmailOut {
                id: email.id,
                kind: email.event_type,
                about: email.about,
                to: email.to,
                reason: email.reason,
                queued_at: email.queued_at,
            })
            .collect(),
    ))
}

#[derive(Deserialize)]
pub struct RetryReq {
    ids: Vec<Uuid>,
}

/// Queues given-up emails again; the worker takes them within seconds.
pub async fn retry_failed_emails(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<RetryReq>,
) -> Result<Json<Value>, ApiError> {
    Ok(Json(
        json!({ "queued": outbox::retry(&pool, &req.ids).await? }),
    ))
}

#[derive(Serialize)]
pub struct IssueSummary {
    number: i64,
    slug: String,
    title: String,
    reading_min: i32,
    sent_on: String,
}

/// The archive: every email that went out, so a new reader sees what they would get before subscribing.
pub async fn issues(State(pool): State<PgPool>) -> Result<Json<Vec<IssueSummary>>, ApiError> {
    let sent = newsletter::sent_issues(&pool).await?;
    Ok(Json(
        sent.into_iter()
            .map(|issue| IssueSummary {
                number: issue.number,
                slug: issue.slug,
                title: issue.title,
                reading_min: issue.reading_min,
                sent_on: issue.sent_at.date().to_string(),
            })
            .collect(),
    ))
}

#[derive(Serialize)]
pub struct DigestOut {
    enabled: bool,
    cadence: DigestCadence,
    /// ISO 8601, UTC.
    next_send: String,
    /// Confirmed subscribers who chose the digest.
    subscribers: i64,
    /// Posts published since the last send time: what the next digest would carry.
    posts_so_far: i64,
}

async fn digest_out(pool: &PgPool, settings: DigestSettings) -> Result<DigestOut, ApiError> {
    let now = OffsetDateTime::now_utc();
    let standing = digest::standing(pool, settings.cadence, now).await?;
    Ok(DigestOut {
        enabled: settings.enabled,
        cadence: settings.cadence,
        next_send: settings
            .cadence
            .next_slot(now)
            .format(&time::format_description::well_known::Rfc3339)
            .map_err(|_| ApiError::BadRequest("could not format the send time".to_owned()))?,
        subscribers: standing.subscribers,
        posts_so_far: standing.posts_since_last_slot,
    })
}

pub async fn get_digest(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<DigestOut>, ApiError> {
    Ok(Json(
        digest_out(&pool, digest::load_settings(&pool).await?).await?,
    ))
}

pub async fn put_digest(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted {
        body: settings,
        journal,
    }): Json<Noted<DigestSettings>>,
) -> Result<Json<DigestOut>, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    digest::save_settings(&pool, settings, note.as_ref()).await?;
    Ok(Json(digest_out(&pool, settings).await?))
}

/// The note on the next digest, as Settings shows it.
#[derive(Serialize)]
pub struct DigestNoteOut {
    subject: String,
    intro: String,
    /// When the digest that carried this text went out, if it has; ISO 8601, UTC.
    sent_at: Option<String>,
}

#[derive(Deserialize)]
pub struct DigestNoteIn {
    subject: String,
    intro: String,
}

fn note_out(stored: digest::StoredNote) -> Result<DigestNoteOut, ApiError> {
    Ok(DigestNoteOut {
        subject: stored.note.subject,
        intro: stored.note.intro,
        sent_at: stored
            .sent_at
            .map(|at| at.format(&time::format_description::well_known::Rfc3339))
            .transpose()
            .map_err(|_| ApiError::Internal)?,
    })
}

pub async fn get_digest_note(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<DigestNoteOut>, ApiError> {
    Ok(Json(note_out(digest::load_note(&pool).await?)?))
}

/// Saves the note for the next digest. New text is unsent even if the old text went out; an empty note clears it.
pub async fn put_digest_note(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(body): Json<DigestNoteIn>,
) -> Result<Json<DigestNoteOut>, ApiError> {
    let note = DigestNote::parse(&body.subject, &body.intro)?;
    digest::save_note(&pool, &note).await?;
    Ok(Json(note_out(digest::load_note(&pool).await?)?))
}
