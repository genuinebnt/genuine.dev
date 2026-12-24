//! The detectors about what AI is used for (docs/redesign/AiUsage.html, "Worth doing"): a model its provider
//! retired, a free key that will not last the day, the same text sent over and over, and a job that asks and finds nothing.
//! They read counts, never what was asked.

use agent_insights::{Action, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::{Date, Duration, OffsetDateTime};

use super::owner_clock::OwnerClock;
use super::pack::InsightInput;
use crate::domain::AiFeature;
use crate::error::AppError;
use crate::infra::ai::model_check::{self, GoneModel, Job};
use crate::infra::ai_usage::{self, background, limits, report};
use crate::infra::{ai, ai_usage::StartedBy};

/// Where the models are chosen.
const MODELS_PAGE: &str = "/admin/settings/ai?tab=models";
/// Where the page is; a finding links to the part of it that shows what it says.
const PAGE: &str = "/admin/analytics/ai";
const SCREENS: [&str; 2] = ["ai", "home"];

fn screens() -> Vec<String> {
    SCREENS.iter().map(|screen| (*screen).to_owned()).collect()
}

/// Where today's requests of a limited key stand.
#[derive(Debug, Clone, PartialEq)]
pub struct KeyFacts {
    pub limit: i64,
    pub used: i64,
    pub started: OffsetDateTime,
    pub ends: OffsetDateTime,
    /// Requests of the last [`PACE_HOURS`], and how many of them no person asked for and the owner can hold.
    pub lately: i64,
    pub lately_background: i64,
    /// The background jobs already wait.
    pub held: bool,
}

/// One post whose text went out again and again on one day.
#[derive(Debug, Clone, PartialEq)]
pub struct SameText {
    pub title: String,
    pub slug: String,
    pub day: Date,
    pub requests: i64,
    pub texts: i64,
    pub tokens: i64,
}

/// What the glossary job came to in the last 30 days.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct GlossaryFacts {
    pub asked: i64,
    pub found: i64,
    pub weekly: bool,
}

#[derive(Debug, Clone, Default)]
pub struct UsageFacts {
    /// `None` when no model is connected or its key has no daily limit that is known.
    pub key: Option<KeyFacts>,
    /// The one with most repeats, of the last seven days.
    pub same_text: Option<SameText>,
    pub glossary: GlossaryFacts,
    /// The chosen models their providers no longer offer.
    pub gone_models: Vec<GoneModel>,
}

/// A chosen model its provider has taken away: every request to it fails until another is picked.
pub struct ModelGone;

impl Detector<InsightInput> for ModelGone {
    fn id(&self) -> &'static str {
        "ai_model_gone"
    }

    fn describes(&self) -> &'static str {
        "A model you chose is no longer offered by its provider, asked once a day."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .usage
            .gone_models
            .iter()
            .map(|gone| {
                let (key, whose, until_then) = match &gone.job {
                    Job::Main => (
                        "main".to_owned(),
                        "The model for your work".to_owned(),
                        "Until you pick another one, everything that runs on it fails.",
                    ),
                    Job::Readers => (
                        "readers".to_owned(),
                        "The model for readers".to_owned(),
                        "Until you pick another one, it cannot answer readers.",
                    ),
                    Job::Extra(route) => (
                        format!("extra {route}"),
                        format!("The extra model “{route}”"),
                        "Until you replace or remove it, what you gave it fails or goes to another model.",
                    ),
                };
                let mut facts = vec![
                    Fact::new("model", gone.model.clone(), "Settings → AI"),
                    Fact::new("used for", whose.clone(), "Settings → AI"),
                ];
                if let Job::Extra(route) = &gone.job {
                    facts.push(Fact::new("name here", route.clone(), "Settings → AI"));
                }
                Finding {
                    detector: self.id().to_owned(),
                    // A model picked instead is another card, should it be retired as well.
                    subject: Subject::new("ai-model", format!("{key} {}", gone.model)),
                    severity: Severity::Act,
                    facts,
                    headline: format!("{whose} is no longer offered"),
                    body: format!("Its provider has retired “{}”. {until_then}", gone.model),
                    action: Some(Action {
                        label: "Pick another model".to_owned(),
                        href: MODELS_PAGE.to_owned(),
                    }),
                    ask: None,
                    surfaces: screens(),
                    value: 1.0,
                    confidence: 0.95,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// Today's requests run out before the key's next day.
pub struct DayRunsOut;

/// The pace is read over this long: one busy minute is not a pace, and this morning says little about tonight.
const PACE_HOURS: i64 = 3;
/// Under this share of the day a forecast is noise.
const DAY_MIN_SHARE: f64 = 0.4;

impl Detector<InsightInput> for DayRunsOut {
    fn id(&self) -> &'static str {
        "ai_day_runs_out"
    }

    fn describes(&self) -> &'static str {
        "At the pace of the last three hours, the key's requests for the day are gone before the day is."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let Some(key) = &input.usage.key else {
            return Vec::new();
        };
        let hours = (now - key.started).as_seconds_f64() / 3_600.0;
        let hours = hours.clamp(0.25, PACE_HOURS as f64);
        let pace = key.lately as f64 / hours;
        let left = key.limit - key.used;
        if left <= 0 || pace < 1.0 || (key.used as f64) < DAY_MIN_SHARE * key.limit as f64 {
            return Vec::new();
        }
        let lasts = |pace: f64| now + Duration::seconds_f64(left as f64 / pace * 3_600.0);
        let runs_out = lasts(pace);
        if runs_out >= key.ends {
            return Vec::new();
        }
        let clock = &input.clock;
        let at = |moment| clock.time_of(moment);
        let pace_shown = pace.round() as i64;
        let mut facts = vec![
            Fact::new(
                "requests used today",
                key.used,
                format!("this site's requests since {}", at(key.started)),
            ),
            Fact::new(
                "requests in a day",
                key.limit,
                "the key's limit, in Settings → AI",
            ),
            Fact::new(
                "requests an hour",
                pace_shown,
                "the average of the last three hours",
            ),
            Fact::new(
                "used up at",
                at(runs_out),
                "what is left ÷ requests an hour",
            ),
            Fact::new("the next day starts at", at(key.ends), "the provider's day"),
        ];
        let without_jobs = (key.lately - key.lately_background) as f64 / hours;
        let holds = !key.held && key.lately_background > 0;
        let mut body = format!(
            "{} of {} are used and about {pace_shown} go out every hour.",
            key.used, key.limit
        );
        if holds {
            facts.push(Fact::new(
                "requests of the background jobs",
                key.lately_background,
                "of the last three hours",
            ));
            let longer = if without_jobs < 1.0 {
                key.ends
            } else {
                lasts(without_jobs).min(key.ends)
            };
            facts.push(Fact::new(
                "without background work",
                at(longer),
                "what is left ÷ the other requests an hour",
            ));
            body.push_str(&if longer == key.ends {
                " Without background work they last until the next day starts.".to_owned()
            } else {
                format!(
                    " Without background work they last until about {}.",
                    at(longer)
                )
            });
        }
        vec![Finding {
            detector: self.id().to_owned(),
            // One card a day, so dismissing today's says nothing about tomorrow's.
            subject: Subject::new("ai-day", key.started.date().to_string()),
            severity: Severity::Warn,
            facts,
            headline: format!("Today’s requests run out around {}", at(runs_out)),
            body,
            action: Some(if holds {
                Action {
                    label: format!("Hold background work until {}", at(key.ends)),
                    href: format!("{PAGE}#jobs"),
                }
            } else {
                Action {
                    label: "See what used them".to_owned(),
                    href: format!("{PAGE}?range=24h"),
                }
            }),
            ask: None,
            surfaces: screens(),
            value: 0.9,
            confidence: 0.8,
            valid_until: Some(key.ends),
        }]
    }
}

/// The same words sent again and again.
pub struct SameTextAgain;

/// Fewer repeats than this cost nothing worth a card.
const REPEATS_MIN: i64 = 20;
/// Where more than half of the requests had something new, saving is just saving.
const REPEATS_SHARE: f64 = 0.5;

impl Detector<InsightInput> for SameTextAgain {
    fn id(&self) -> &'static str {
        "ai_same_text"
    }

    fn describes(&self) -> &'static str {
        "One post was sent to the model many times in a day, most of them with nothing changed."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let Some(same) = &input.usage.same_text else {
            return Vec::new();
        };
        let repeats = same.requests - same.texts;
        if repeats < REPEATS_MIN || (repeats as f64) < REPEATS_SHARE * same.requests as f64 {
            return Vec::new();
        }
        let wasted = same.tokens * repeats / same.requests;
        let day = input.clock.day_of(same.day);
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("post-day", format!("{} {}", same.slug, same.day)),
            severity: Severity::Warn,
            facts: vec![
                Fact::new("title", same.title.clone(), "documents.title"),
                Fact::new("day", day.clone(), "the owner's day"),
                Fact::new(
                    "requests with this post",
                    same.requests,
                    "the AI log, that day",
                ),
                Fact::new(
                    "different versions of the text",
                    same.texts,
                    "a hash of what was sent",
                ),
                Fact::new(
                    "requests with nothing new",
                    repeats,
                    "requests less different versions",
                ),
                Fact::new(
                    "tokens for text already sent",
                    wasted,
                    "its tokens × the share of repeats",
                ),
            ],
            headline: format!("One post was sent {} times on {day}", same.requests),
            body: format!(
                "“{}” had changed {} times. The other {} requests sent the same words again.",
                same.title, same.texts, repeats
            ),
            action: Some(Action {
                label: format!("See the {} requests", same.requests),
                href: format!("{PAGE}?view=log&features=search&day={}", same.day),
            }),
            ask: None,
            surfaces: screens(),
            value: 0.6,
            confidence: 0.95,
            valid_until: None,
        }]
    }
}

/// The glossary job asks and asks and finds nothing.
pub struct IdleGlossary;

const GLOSSARY_MIN_ASKED: i64 = 20;
const GLOSSARY_FOUND_SHARE: f64 = 0.15;

impl Detector<InsightInput> for IdleGlossary {
    fn id(&self) -> &'static str {
        "ai_idle_job"
    }

    fn describes(&self) -> &'static str {
        "Glossary drafts asked twenty times or more in a month and nearly always found nothing new."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let job = &input.usage.glossary;
        if job.weekly
            || job.asked < GLOSSARY_MIN_ASKED
            || job.found as f64 > GLOSSARY_FOUND_SHARE * job.asked as f64
        {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("ai-job", "glossary"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "pages read",
                    job.asked,
                    "the AI log, glossary drafts, 30 days",
                ),
                Fact::new(
                    "pages with a new term",
                    job.found,
                    "of those, the ones that left a suggestion",
                ),
            ],
            headline: "Glossary drafts mostly find nothing new".to_owned(),
            body: format!(
                "Of the last {} pages it read, {} had a term to suggest. Once a week, it reads a page you keep editing once.",
                job.asked, job.found
            ),
            action: Some(Action {
                label: "Run it once a week".to_owned(),
                href: format!("{PAGE}#jobs"),
            }),
            ask: None,
            surfaces: screens(),
            value: 0.4,
            confidence: 0.85,
            valid_until: None,
        }]
    }
}

pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(ModelGone),
        Box::new(DayRunsOut),
        Box::new(SameTextAgain),
        Box::new(IdleGlossary),
    ]
}

async fn key_facts(pool: &PgPool, now: OffsetDateTime) -> Result<Option<KeyFacts>, AppError> {
    let settings = ai::load_settings(pool).await?;
    let limit = limits::load(pool)
        .await
        .for_chat(settings.provider, &settings.model)
        .requests_per_day;
    let (Some(limit), Some(_)) = (limit, ai::resolve_api_key(&settings)) else {
        return Ok(None);
    };
    let day = limits::key_day(settings.provider, now);
    let used = report::model_day(pool, &settings.model, day.started).await?;
    let (lately, lately_background): (i64, i64) = sqlx::query_as(
        "select count(*), count(*) filter (where started_by = $3 and feature = any($4)) from ai_calls \
         where model = $1 and created_at >= greatest($2, now() - make_interval(hours => $5)) \
           and outcome not in ('rate_limited', 'day_used_up')",
    )
    .bind(&settings.model)
    .bind(day.started)
    .bind(StartedBy::Itself.key())
    .bind([AiFeature::Glossary.key(), AiFeature::Brief.key()])
    .bind(PACE_HOURS as i32)
    .fetch_one(pool)
    .await?;
    Ok(Some(KeyFacts {
        limit: i64::from(limit),
        used: used.today,
        started: day.started,
        ends: day.ends,
        lately,
        lately_background,
        held: background::held_until(pool).await?.is_some(),
    }))
}

pub async fn gather(
    pool: &PgPool,
    now: OffsetDateTime,
    clock: &OwnerClock,
) -> Result<UsageFacts, AppError> {
    let same_text: Option<(String, String, Date, i64, i64, i64)> = sqlx::query_as(
        "select d.title, d.slug, c.day, c.requests, c.texts, c.tokens from ( \
             select document_id, (created_at at time zone $1)::date as day, count(*) as requests, \
                    count(distinct sent_hash) as texts, sum(input_tokens)::int8 as tokens \
             from ai_calls where sent_hash is not null and document_id is not null and started_by = $2 \
                  and created_at > now() - interval '7 days' group by 1, 2) c \
         join documents d on d.id = c.document_id order by c.requests - c.texts desc limit 1",
    )
    .bind(clock.zone_name())
    .bind(StartedBy::Itself.key())
    .fetch_optional(pool)
    .await?;
    let (asked, found): (i64, i64) = sqlx::query_as(
        "select count(distinct action_id), count(distinct action_id) filter (where useful) from ai_calls \
         where feature = $1 and useful is not null and created_at > now() - interval '30 days'",
    )
    .bind(AiFeature::Glossary.key())
    .fetch_one(pool)
    .await?;
    Ok(UsageFacts {
        key: key_facts(pool, now).await?,
        same_text: same_text.map(|(title, slug, day, requests, texts, tokens)| SameText {
            title,
            slug,
            day,
            requests,
            texts,
            tokens,
        }),
        glossary: GlossaryFacts {
            asked,
            found,
            weekly: ai_usage::load_features(pool).await.glossary_weekly,
        },
        gone_models: model_check::gone(pool).await?,
    })
}

#[cfg(test)]
mod tests {
    use time::macros::{date, datetime};

    use super::*;

    const NOW: OffsetDateTime = datetime!(2026-12-23 11:00 UTC);

    fn key() -> KeyFacts {
        KeyFacts {
            limit: 500,
            used: 298,
            started: datetime!(2026-12-23 08:00 UTC),
            ends: datetime!(2026-12-24 08:00 UTC),
            lately: 291,
            lately_background: 57,
            held: false,
        }
    }

    fn with(usage: UsageFacts) -> InsightInput {
        InsightInput {
            usage,
            ..InsightInput::default()
        }
    }

    fn day_card(key: KeyFacts) -> Vec<Finding> {
        DayRunsOut.detect(
            &with(UsageFacts {
                key: Some(key),
                ..UsageFacts::default()
            }),
            NOW,
        )
    }

    fn honest(finding: &Finding) {
        let text = format!("{} {}", finding.headline, finding.body);
        assert!(agent_insights::verify(&text, &finding.facts), "{text}");
    }

    #[test]
    fn a_retired_model_is_a_card_that_says_whose_it_was() {
        let found = ModelGone.detect(
            &with(UsageFacts {
                gone_models: [Job::Readers, Job::Extra("deep-2".to_owned())]
                    .map(|job| GoneModel {
                        provider: crate::domain::AiProviderKind::Gemini,
                        model: "light-2.5".to_owned(),
                        job,
                    })
                    .to_vec(),
                ..UsageFacts::default()
            }),
            NOW,
        );
        assert_eq!(
            found[0].headline,
            "The model for readers is no longer offered"
        );
        assert!(found[0].body.contains("light-2.5"), "{}", found[0].body);
        assert_ne!(found[0].subject, found[1].subject);
        found.iter().for_each(honest);
    }

    #[test]
    fn a_day_that_will_not_last_says_when_it_ends_and_what_holding_the_jobs_gains() {
        let found = day_card(key());
        assert_eq!(
            found[0].headline,
            "Today’s requests run out around 13:00 UTC"
        );
        assert!(
            found[0].body.ends_with("until about 13:35 UTC."),
            "{}",
            found[0].body
        );
        assert_eq!(
            found[0].action.as_ref().map(|action| action.label.as_str()),
            Some("Hold background work until 08:00 UTC")
        );
        honest(&found[0]);
    }

    #[test]
    fn a_day_that_lasts_or_is_already_gone_or_hardly_used_is_quiet() {
        assert!(
            day_card(KeyFacts {
                lately: 20,
                ..key()
            })
            .is_empty()
        );
        assert!(day_card(KeyFacts { used: 500, ..key() }).is_empty());
        assert!(day_card(KeyFacts { used: 100, ..key() }).is_empty());
    }

    #[test]
    fn holding_is_offered_only_while_there_is_something_to_hold() {
        let held = day_card(KeyFacts {
            held: true,
            ..key()
        });
        assert_eq!(
            held[0].action.as_ref().map(|action| action.label.as_str()),
            Some("See what used them")
        );
        honest(&held[0]);
    }

    #[test]
    fn the_same_text_is_a_card_only_when_most_of_it_was_sent_before() {
        let same = |requests, texts| {
            SameTextAgain.detect(
                &with(UsageFacts {
                    same_text: Some(SameText {
                        title: "Raft, drawn".to_owned(),
                        slug: "raft-drawn".to_owned(),
                        day: date!(2026 - 12 - 21),
                        requests,
                        texts,
                        tokens: 620_600,
                    }),
                    ..UsageFacts::default()
                }),
                NOW,
            )
        };
        let found = same(214, 23);
        assert_eq!(
            found[0].headline,
            "One post was sent 214 times on Mon 21 Dec"
        );
        honest(&found[0]);
        assert!(same(214, 180).is_empty());
        assert!(same(12, 1).is_empty());
    }

    #[test]
    fn a_glossary_job_that_finds_nothing_is_a_card_until_it_runs_weekly() {
        let job = |asked, found, weekly| {
            IdleGlossary.detect(
                &with(UsageFacts {
                    glossary: GlossaryFacts {
                        asked,
                        found,
                        weekly,
                    },
                    ..UsageFacts::default()
                }),
                NOW,
            )
        };
        honest(&job(96, 5, false)[0]);
        assert!(job(96, 5, true).is_empty());
        assert!(job(96, 40, false).is_empty());
        assert!(job(6, 0, false).is_empty());
    }
}
