//! The detectors about readers who wrote back (docs/AGENT-PLAN.md §38, Community, Discover and Newsletter rows):
//! comments nobody answered, comments waiting for approval, questions many readers asked, and subscribers joining or
//! stopping. Reader text is never put in a finding: a card names a post and counts, not what a stranger wrote.
//!
//! Not built, for want of data: opens and clicks are not recorded, so "best day to send" and "subject-line history"
//! have nothing to read, and a subscriber who unsubscribes keeps no date, so churn cannot be dated.

use agent_insights::{Action, Ask, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use super::pack::InsightInput;
use crate::error::AppError;

/// Comments on one post that the owner has not replied to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnansweredOnPost {
    pub slug: String,
    pub title: String,
    pub comments: i64,
    pub oldest_days: i64,
}

/// A question several readers asked Discover, and the post that came out nearest.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReaderQuestion {
    pub key: String,
    pub question: String,
    pub askers: i64,
    pub nearest_slug: String,
    pub nearest_title: String,
}

/// What the community detectors read.
#[derive(Debug, Clone, Default)]
pub struct CommunityFacts {
    pub unanswered: Vec<UnansweredOnPost>,
    /// Comments held for approval, and the age in days of the oldest.
    pub held: i64,
    pub oldest_held_days: i64,
    pub questions: Vec<ReaderQuestion>,
    /// Newsletter subscribers confirmed in the last 28 days and the 28 before.
    pub joined_recent: i64,
    pub joined_before: i64,
    pub confirmed_total: i64,
}

const SCREENS: [&str; 2] = ["articles", "library"];

fn screens() -> Vec<String> {
    SCREENS.iter().map(|screen| (*screen).to_owned()).collect()
}

/// A comment waited more than this many days for an answer.
const UNANSWERED_AFTER_DAYS: i64 = 3;

/// Reader comments nobody has replied to.
pub struct UnansweredComments;

impl Detector<InsightInput> for UnansweredComments {
    fn id(&self) -> &'static str {
        "unanswered_comments"
    }

    fn describes(&self) -> &'static str {
        "Reader comments on a post that have had no reply for three days."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .community
            .unanswered
            .iter()
            .filter(|post| post.comments > 0 && post.oldest_days >= UNANSWERED_AFTER_DAYS)
            .take(3)
            .map(|post| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("post", &post.slug),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("title", post.title.clone(), "documents.title"),
                    Fact::new("comments with no reply", post.comments, "comments with no by_owner reply"),
                    Fact::new("days the oldest has waited", post.oldest_days, "now() - comments.created_at"),
                ],
                headline: format!(
                    "{} {} on “{}” still wait for a reply",
                    post.comments,
                    if post.comments == 1 { "comment" } else { "comments" },
                    post.title
                ),
                body: format!("The oldest has waited {} days.", post.oldest_days),
                action: Some(Action { label: "Open comments".to_owned(), href: "/admin/comments".to_owned() }),
                ask: Some(Ask {
                    label: "Draft replies".to_owned(),
                    prompt: format!(
                        "{} reader comments on “{}” have no reply. Draft a short reply to each, in my voice, as drafts I can edit.",
                        post.comments, post.title
                    ),
                }),
                surfaces: screens(),
                value: 0.55,
                confidence: 0.95,
                valid_until: None,
            })
            .collect()
    }
}

/// Comments held for approval that have waited a day.
pub struct HeldComments;

impl Detector<InsightInput> for HeldComments {
    fn id(&self) -> &'static str {
        "held_comments"
    }

    fn describes(&self) -> &'static str {
        "Comments held for your approval, the oldest more than a day ago."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let community = &input.community;
        if community.held == 0 || community.oldest_held_days < 1 {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "held-comments"),
            severity: Severity::Warn,
            facts: vec![
                Fact::new("comments held", community.held, "comments where held"),
                Fact::new(
                    "days the oldest has waited",
                    community.oldest_held_days,
                    "now() - comments.created_at",
                ),
            ],
            headline: format!(
                "{} {} for your approval",
                community.held,
                if community.held == 1 {
                    "comment waits"
                } else {
                    "comments wait"
                }
            ),
            body: format!(
                "Readers cannot see them; the oldest was held {} days ago.",
                community.oldest_held_days
            ),
            action: Some(Action {
                label: "Open comments".to_owned(),
                href: "/admin/comments".to_owned(),
            }),
            ask: None,
            surfaces: screens(),
            value: 0.7,
            confidence: 1.0,
            valid_until: None,
        }]
    }
}

/// A question that several readers asked Discover.
pub struct ReaderQuestions;

const QUESTION_MIN_ASKERS: i64 = 3;
const QUESTIONS_SHOWN: usize = 2;

impl Detector<InsightInput> for ReaderQuestions {
    fn id(&self) -> &'static str {
        "reader_questions"
    }

    fn describes(&self) -> &'static str {
        "A question three or more readers asked Discover in the last two months."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let mut asked: Vec<&ReaderQuestion> = input
            .community
            .questions
            .iter()
            .filter(|question| question.askers >= QUESTION_MIN_ASKERS)
            .collect();
        asked.sort_by_key(|question| std::cmp::Reverse(question.askers));
        asked
            .into_iter()
            .take(QUESTIONS_SHOWN)
            .map(|question| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("question", &question.key),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("question", question.question.clone(), "discover_question_asks.question"),
                    Fact::new("readers who asked", question.askers, "distinct visitor-days in discover_question_asks"),
                    Fact::new("closest post", question.nearest_title.clone(), "the page that came out on top"),
                ],
                headline: format!("{} readers asked “{}”", question.askers, question.question),
                body: format!("The closest post is “{}”; if it does not answer this, a post could.", question.nearest_title),
                action: Some(Action { label: "Start a draft".to_owned(), href: "/admin/new".to_owned() }),
                ask: Some(Ask {
                    label: "Start from my notes".to_owned(),
                    prompt: format!(
                        "{} readers asked “{}”. From my notes and posts, outline a post that answers it, and say how it differs from “{}”.",
                        question.askers, question.question, question.nearest_title
                    ),
                }),
                surfaces: vec!["articles".to_owned()],
                value: 0.5,
                confidence: (question.askers as f32 / 8.0).clamp(0.4, 0.9),
                valid_until: None,
            })
            .collect()
    }
}

/// Subscribers joining much faster or slower than the month before.
pub struct SubscriberGrowth;

const GROWTH_MIN: i64 = 6;

impl Detector<InsightInput> for SubscriberGrowth {
    fn id(&self) -> &'static str {
        "subscriber_growth"
    }

    fn describes(&self) -> &'static str {
        "New subscribers in four weeks compared with the four weeks before, once either has six."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let community = &input.community;
        let (recent, before) = (community.joined_recent, community.joined_before);
        if recent.max(before) < GROWTH_MIN {
            return Vec::new();
        }
        let faster = recent as f64 >= 2.0 * before as f64;
        let slower = (recent as f64) * 2.0 <= before as f64;
        if !faster && !slower {
            return Vec::new();
        }
        let (headline, body) = if faster {
            (
                format!("{recent} people subscribed in four weeks, up from {before}"),
                "The newsletter is growing faster than last month.".to_owned(),
            )
        } else {
            (
                format!("{recent} people subscribed in four weeks, down from {before}"),
                "Fewer than half as many joined as the month before.".to_owned(),
            )
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "subscriber-growth"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "subscribed in the last 28 days",
                    recent,
                    "subscribers.confirmed_at",
                ),
                Fact::new(
                    "subscribed in the 28 days before",
                    before,
                    "subscribers.confirmed_at",
                ),
                Fact::new(
                    "confirmed subscribers",
                    community.confirmed_total,
                    "subscribers where status is confirmed",
                ),
            ],
            headline,
            body,
            action: Some(Action {
                label: "Open the newsletter".to_owned(),
                href: "/admin/settings/newsletter".to_owned(),
            }),
            ask: None,
            surfaces: vec!["articles".to_owned()],
            value: 0.35,
            confidence: 0.7,
            valid_until: None,
        }]
    }
}

/// The community detectors, in the order the settings screen lists them.
pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(UnansweredComments),
        Box::new(HeldComments),
        Box::new(ReaderQuestions),
        Box::new(SubscriberGrowth),
    ]
}

/// Reads comments, held comments, Discover questions and subscriber counts. Demo rows never count.
pub async fn gather(pool: &PgPool, now: OffsetDateTime) -> Result<CommunityFacts, AppError> {
    let unanswered: Vec<(String, String, i64, OffsetDateTime)> = sqlx::query_as(
        "select d.slug, d.title, count(*)::int8, min(c.created_at) \
         from comments c join documents d on d.id = c.document_id \
         where c.parent_id is null and not c.held and not c.by_owner and not c.is_demo \
           and not exists (select 1 from comments r where r.parent_id = c.id and r.by_owner) \
         group by d.slug, d.title order by 3 desc limit 10",
    )
    .fetch_all(pool)
    .await?;
    let held: (i64, Option<OffsetDateTime>) = sqlx::query_as(
        "select count(*)::int8, min(created_at) from comments where held and not is_demo",
    )
    .fetch_one(pool)
    .await?;
    let questions: Vec<(String, String, i64, String, String)> = sqlx::query_as(
        "select a.question_key, (array_agg(a.question order by a.asked_at desc))[1], count(*)::int8, \
                (array_agg(a.nearest_slug order by a.asked_at desc))[1], \
                coalesce((select d.title from documents d where d.slug = (array_agg(a.nearest_slug order by a.asked_at desc))[1]), '') \
         from discover_question_asks a \
         where a.asked_at > $1 and not a.is_demo \
         group by a.question_key having count(*) >= 2 order by 3 desc limit 10",
    )
    .bind(now - Duration::days(60))
    .fetch_all(pool)
    .await?;
    let (joined_recent, joined_before, confirmed_total): (i64, i64, i64) =
        sqlx::query_as(
            "select count(*) filter (where status = 'confirmed' and confirmed_at >= $1)::int8, \
                    count(*) filter (where status = 'confirmed' and confirmed_at >= $2 and confirmed_at < $1)::int8, \
                    count(*) filter (where status = 'confirmed')::int8 \
             from subscribers",
        )
        .bind(now - Duration::days(28))
        .bind(now - Duration::days(56))
        .fetch_one(pool)
        .await?;
    Ok(CommunityFacts {
        unanswered: unanswered
            .into_iter()
            .map(|(slug, title, comments, oldest)| UnansweredOnPost {
                slug,
                title,
                comments,
                oldest_days: (now - oldest).whole_days().max(0),
            })
            .collect(),
        held: held.0,
        oldest_held_days: held
            .1
            .map_or(0, |oldest| (now - oldest).whole_days().max(0)),
        questions: questions
            .into_iter()
            .map(
                |(key, question, askers, nearest_slug, nearest_title)| ReaderQuestion {
                    key,
                    question,
                    askers,
                    nearest_slug,
                    nearest_title,
                },
            )
            .collect(),
        joined_recent,
        joined_before,
        confirmed_total,
    })
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn with(facts: CommunityFacts) -> InsightInput {
        InsightInput {
            community: facts,
            ..InsightInput::default()
        }
    }

    #[test]
    fn a_comment_waits_three_days_before_it_is_called_unanswered() {
        let post = |days| UnansweredOnPost {
            slug: "raft".into(),
            title: "Raft".into(),
            comments: 2,
            oldest_days: days,
        };
        let waiting = UnansweredComments.detect(
            &with(CommunityFacts {
                unanswered: vec![post(5)],
                ..CommunityFacts::default()
            }),
            NOW,
        );
        assert_eq!(
            waiting[0].headline,
            "2 comments on “Raft” still wait for a reply"
        );
        let fresh = UnansweredComments.detect(
            &with(CommunityFacts {
                unanswered: vec![post(1)],
                ..CommunityFacts::default()
            }),
            NOW,
        );
        assert!(fresh.is_empty());
    }

    #[test]
    fn held_comments_wait_a_day_and_never_quote_a_reader() {
        let facts = |days| CommunityFacts {
            held: 1,
            oldest_held_days: days,
            ..CommunityFacts::default()
        };
        assert!(HeldComments.detect(&with(facts(0)), NOW).is_empty());
        let found = HeldComments.detect(&with(facts(2)), NOW);
        assert_eq!(found[0].headline, "1 comment waits for your approval");
    }

    #[test]
    fn a_question_needs_three_askers_and_the_most_asked_come_first() {
        let question = |key: &str, askers| ReaderQuestion {
            key: key.into(),
            question: format!("what is {key}"),
            askers,
            nearest_slug: "raft".into(),
            nearest_title: "Raft".into(),
        };
        let facts = CommunityFacts {
            questions: vec![question("a", 3), question("b", 8), question("c", 2)],
            ..CommunityFacts::default()
        };
        let found = ReaderQuestions.detect(&with(facts), NOW);
        let keys: Vec<&str> = found.iter().map(|f| f.subject.id.as_str()).collect();
        assert_eq!(keys, ["b", "a"]);
    }

    #[test]
    fn growth_is_judged_only_with_a_real_count_and_a_clear_change() {
        let facts = |recent, before| CommunityFacts {
            joined_recent: recent,
            joined_before: before,
            confirmed_total: 40,
            ..CommunityFacts::default()
        };
        assert!(SubscriberGrowth.detect(&with(facts(3, 1)), NOW).is_empty());
        assert!(SubscriberGrowth.detect(&with(facts(8, 7)), NOW).is_empty());
        assert!(
            SubscriberGrowth.detect(&with(facts(14, 6)), NOW)[0]
                .headline
                .contains("up from 6")
        );
        assert!(
            SubscriberGrowth.detect(&with(facts(2, 9)), NOW)[0]
                .headline
                .contains("down from 9")
        );
    }

    #[test]
    fn every_sentence_uses_only_numbers_and_names_its_facts_contain() {
        let data = with(CommunityFacts {
            unanswered: vec![UnansweredOnPost {
                slug: "raft".into(),
                title: "Raft".into(),
                comments: 2,
                oldest_days: 5,
            }],
            held: 2,
            oldest_held_days: 3,
            questions: vec![ReaderQuestion {
                key: "k".into(),
                question: "why raft".into(),
                askers: 5,
                nearest_slug: "raft".into(),
                nearest_title: "Raft".into(),
            }],
            joined_recent: 14,
            joined_before: 6,
            confirmed_total: 40,
            ..CommunityFacts::default()
        });
        for detector in detectors() {
            for finding in detector.detect(&data, NOW) {
                for text in [&finding.headline, &finding.body] {
                    assert!(
                        agent_insights::verify(text, &finding.facts),
                        "{}: {text}",
                        detector.id()
                    );
                }
            }
        }
    }
}
