//! Small true things about the site that need nothing done: what the Articles panel and the Library card say in the places
//! no finding needs. Each is a [`Detector`] like the others, so it is stored, explained under "Why" and switched off the
//! same way, but its findings are [`Severity::Calm`]: they come after every real one, change places from day to day and
//! tell nobody anything.
//!
//! The rule for a new one: it is true, it never sounds like a problem, and the page it is on does not already say it. Three
//! of them ([`NewestPost`], [`ReadingInAll`], [`NextPost`]) hold for any site with one post, which is what keeps three
//! cards on the panel.

use agent_insights::{Action, Detector, Fact, Finding, Severity, Subject};
use time::{Duration, OffsetDateTime};

use super::analytics::PostTraffic;
use super::pack::{DocFact, InsightInput, days_between, edited_ago, on, open_post, posts};
use crate::domain::{Status, post_path};

/// The surfaces that always say something.
pub const FILLED: [&str; 2] = ["articles", "library"];

/// Something that changes with what readers and the owner do: said before the ones that always hold.
const NEWS: f32 = 0.6;
/// Something that holds for weeks.
const STANDING: f32 = 0.3;
/// Said only when nothing else is left to say.
const LAST: f32 = 0.1;

/// The complete days the view counts of [`super::analytics::AnalyticsFacts`] cover.
const WINDOW_DAYS: i64 = 28;
/// Views below this are a handful of visits, not something to tell.
const MIN_VIEWS: i64 = 5;
/// Posts one check may name, so there is another when the owner sets one aside.
const NAMED: usize = 3;

pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(DraftInHand),
        Box::new(NextOut),
        Box::new(StillRead),
        Box::new(ReadToTheEnd),
        Box::new(ViewsRising),
        Box::new(NewestPost),
        Box::new(ReadingInAll),
        Box::new(LongestPost),
        Box::new(FirstPost),
        Box::new(NextPost),
    ]
}

/// Whether `detector` only raises highlights, which are not there to be acted on.
pub fn is_highlight(detector: &str) -> bool {
    detectors().iter().any(|known| known.id() == detector)
}

/// "9 hours" or "25 minutes": how long something takes to read, to the hour from an hour and a half on.
fn reading(minutes: i32) -> String {
    let (count, unit) = if minutes < 90 {
        (minutes, "minute")
    } else {
        ((minutes + 30) / 60, "hour")
    };
    format!("{count} {unit}{}", if count == 1 { "" } else { "s" })
}

fn published(input: &InsightInput) -> Vec<(&DocFact, OffsetDateTime)> {
    let mut dated: Vec<_> = posts(input, Status::Published)
        .filter_map(|doc| Some((doc, doc.published_at?)))
        .collect();
    dated.sort_by_key(|(_, at)| *at);
    dated
}

fn title_fact(title: &str) -> Fact {
    Fact::new("title", title.to_owned(), "documents.title")
}

fn reading_fact(doc: &DocFact) -> Fact {
    Fact::new(
        "takes to read",
        reading(doc.reading_min),
        "documents.reading_min",
    )
}

fn views_fact(post: &PostTraffic) -> Fact {
    Fact::new(
        "views in the last 28 days",
        post.recent,
        "count of page_views for the post, 28 complete days",
    )
}

fn read_post(slug: &str) -> Action {
    Action {
        label: "Read it".to_owned(),
        href: post_path(slug),
    }
}

fn highlight(
    detector: &str,
    subject: Subject,
    value: f32,
    facts: Vec<Fact>,
    headline: String,
    body: String,
    action: Option<Action>,
) -> Finding {
    Finding {
        detector: detector.to_owned(),
        subject,
        severity: Severity::Calm,
        facts,
        headline,
        body,
        action,
        ask: None,
        surfaces: on(&FILLED),
        value,
        confidence: 1.0,
        valid_until: None,
    }
}

/// The draft edited last.
pub struct DraftInHand;

const IN_HAND_DAYS: i64 = 28;
const IN_HAND_MIN_WORDS: usize = 30;

impl Detector<InsightInput> for DraftInHand {
    fn id(&self) -> &'static str {
        "draft_in_hand"
    }

    fn describes(&self) -> &'static str {
        "The draft you worked on last, within four weeks."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        posts(input, Status::Draft)
            .filter(|doc| doc.words >= IN_HAND_MIN_WORDS)
            .max_by_key(|doc| doc.updated_at)
            .into_iter()
            .filter_map(|doc| {
                let days = days_between(doc.updated_at, now);
                (days <= IN_HAND_DAYS).then(|| {
                    highlight(
                        self.id(),
                        Subject::new("post", &doc.slug),
                        NEWS,
                        vec![
                            title_fact(&doc.title),
                            reading_fact(doc),
                            Fact::new("days since last edit", days, "now() - documents.updated_at"),
                        ],
                        format!("“{}” is the draft you worked on last", doc.title),
                        format!(
                            "{} of reading so far, last edited {}.",
                            reading(doc.reading_min),
                            edited_ago(days)
                        ),
                        Some(Action {
                            label: "Keep writing".to_owned(),
                            ..open_post(&doc.slug)
                        }),
                    )
                })
            })
            .collect()
    }
}

/// The scheduled post that goes out first.
pub struct NextOut;

impl Detector<InsightInput> for NextOut {
    fn id(&self) -> &'static str {
        "next_out"
    }

    fn describes(&self) -> &'static str {
        "The scheduled post that goes out next, and when."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let next = posts(input, Status::Scheduled)
            .filter_map(|doc| Some((doc, doc.scheduled_at?)))
            .min_by_key(|(_, at)| *at);
        let Some((doc, at)) = next else {
            return Vec::new();
        };
        let when = input.clock.when(at);
        let mailed = if doc.notifies {
            "Your subscribers get it by email."
        } else {
            "It goes out without an email."
        };
        vec![Finding {
            // The Library has its week beside this card, with the same post in it.
            surfaces: on(&["articles"]),
            ..highlight(
                self.id(),
                Subject::new("post", &doc.slug),
                NEWS,
                vec![
                    title_fact(&doc.title),
                    Fact::new("goes out", when.clone(), "documents.scheduled_at"),
                    reading_fact(doc),
                ],
                format!("“{}” goes out {when}", doc.title),
                format!("{} of reading. {mailed}", reading(doc.reading_min)),
                Some(open_post(&doc.slug)),
            )
        }]
    }
}

/// Posts that are months old and read as much as ever.
pub struct StillRead;

const STILL_READ_AFTER_DAYS: i64 = 90;
const DAYS_IN_MONTH: i64 = 30;
/// From here on an age is said in years.
const YEARS_FROM_DAYS: i64 = 730;

/// "7 months" or "2 years": how long ago a post at least [`STILL_READ_AFTER_DAYS`] old came out.
fn age(days: i64) -> String {
    if days < YEARS_FROM_DAYS {
        format!("{} months", days / DAYS_IN_MONTH)
    } else {
        format!("{} years", days / 365)
    }
}

impl Detector<InsightInput> for StillRead {
    fn id(&self) -> &'static str {
        "still_read"
    }

    fn describes(&self) -> &'static str {
        "Posts more than three months old that are read at least as much as the month before."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let mut lasting: Vec<&PostTraffic> = input
            .analytics
            .posts
            .iter()
            .filter(|post| days_between(post.published_at, now) >= STILL_READ_AFTER_DAYS)
            .filter(|post| post.recent >= MIN_VIEWS && post.recent >= post.prior)
            .collect();
        lasting.sort_by_key(|post| std::cmp::Reverse(post.recent));
        lasting
            .into_iter()
            .take(NAMED)
            .map(|post| {
                let age = age(days_between(post.published_at, now));
                highlight(
                    self.id(),
                    Subject::new("post", &post.slug),
                    NEWS,
                    vec![
                        title_fact(&post.title),
                        Fact::new("age", age.clone(), "now() - documents.published_at"),
                        views_fact(post),
                    ],
                    format!("“{}” is still being read", post.title),
                    format!(
                        "It came out {age} ago and was opened {} times in the last {WINDOW_DAYS} days.",
                        post.recent
                    ),
                    Some(read_post(&post.slug)),
                )
            })
            .collect()
    }
}

/// Posts most readers finish.
pub struct ReadToTheEnd;

const END_MIN_MEASURED: i64 = 20;
const END_MIN_SHARE: u8 = 50;

impl Detector<InsightInput> for ReadToTheEnd {
    fn id(&self) -> &'static str {
        "read_to_end"
    }

    fn describes(&self) -> &'static str {
        "Posts that at least half of their readers follow to the end."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let mut finished: Vec<_> = input
            .analytics
            .depth
            .iter()
            .filter(|post| post.depth.measured >= END_MIN_MEASURED)
            .filter_map(|post| Some((post, post.depth.share(post.depth.reached_end)?)))
            .filter(|(_, share)| *share >= END_MIN_SHARE)
            .collect();
        finished.sort_by_key(|(_, share)| std::cmp::Reverse(*share));
        finished
            .into_iter()
            .take(NAMED)
            .map(|(post, share)| {
                highlight(
                    self.id(),
                    Subject::new("post", &post.slug),
                    NEWS,
                    vec![
                        title_fact(&post.title),
                        Fact::new(
                            "reached the end, percent",
                            share,
                            "page_views at the last checkpoint, of those with a recorded depth",
                        ),
                        Fact::new(
                            "readers who reached the end",
                            post.depth.reached_end,
                            "page_views at the last checkpoint",
                        ),
                        Fact::new(
                            "readers measured",
                            post.depth.measured,
                            "page_views with a recorded depth",
                        ),
                    ],
                    format!("{share}% of readers finish “{}”", post.title),
                    format!(
                        "{} of {} measured readers got to the end.",
                        post.depth.reached_end, post.depth.measured
                    ),
                    Some(read_post(&post.slug)),
                )
            })
            .collect()
    }
}

/// Four weeks with more views than the four before.
pub struct ViewsRising;

const RISING_MIN_VIEWS: i64 = 20;

impl Detector<InsightInput> for ViewsRising {
    fn id(&self) -> &'static str {
        "views_rising"
    }

    fn describes(&self) -> &'static str {
        "Four weeks with more views than the four weeks before."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.analytics;
        if facts.history_days < 2 * WINDOW_DAYS {
            return Vec::new();
        }
        let yesterday = now.date() - Duration::days(1);
        let between = |newest: i64, oldest: i64| -> i64 {
            let (first, last) = (
                yesterday - Duration::days(oldest),
                yesterday - Duration::days(newest),
            );
            facts
                .daily_views
                .iter()
                .filter(|entry| (first..=last).contains(&entry.day))
                .map(|entry| entry.views)
                .sum()
        };
        let recent = between(0, WINDOW_DAYS - 1);
        let prior = between(WINDOW_DAYS, 2 * WINDOW_DAYS - 1);
        if recent < RISING_MIN_VIEWS || recent <= prior {
            return Vec::new();
        }
        vec![Finding {
            // The Library's own tile has this count.
            surfaces: on(&["articles"]),
            ..highlight(
                self.id(),
                // One a month: setting this month's aside says nothing about the next.
                Subject::new(
                    "month",
                    format!("{}-{:02}", now.year(), u8::from(now.month())),
                ),
                NEWS,
                vec![
                    Fact::new(
                        "views in the last 28 days",
                        recent,
                        "count of all page_views, 28 complete days",
                    ),
                    Fact::new(
                        "views in the 28 days before",
                        prior,
                        "count of all page_views, the 28 days before those",
                    ),
                ],
                format!("{recent} views in the last {WINDOW_DAYS} days"),
                format!("The {WINDOW_DAYS} days before had {prior}."),
                Some(Action {
                    label: "Open Analytics".to_owned(),
                    href: "/admin/analytics".to_owned(),
                }),
            )
        }]
    }
}

/// The post published last, and how often it was opened.
pub struct NewestPost;

impl Detector<InsightInput> for NewestPost {
    fn id(&self) -> &'static str {
        "newest_post"
    }

    fn describes(&self) -> &'static str {
        "The post you published last, and how often it has been opened."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let Some((doc, at)) = published(input).pop() else {
            return Vec::new();
        };
        let days = days_between(at, now);
        let opened = input
            .analytics
            .posts
            .iter()
            .find(|post| post.slug == doc.slug && post.recent >= MIN_VIEWS);
        let mut facts = vec![
            title_fact(&doc.title),
            Fact::new(
                "days since it came out",
                days,
                "now() - documents.published_at",
            ),
            reading_fact(doc),
        ];
        let out = match days {
            0 | 1 => edited_ago(days),
            _ => format!("{days} days ago"),
        };
        let (value, headline, body) = match opened {
            Some(post) => {
                facts.push(views_fact(post));
                (
                    NEWS,
                    format!("“{}” was opened {} times", doc.title, post.recent),
                    format!("In the last {WINDOW_DAYS} days. It is your newest post, out {out}."),
                )
            }
            None => (
                STANDING,
                format!("“{}” is your newest post", doc.title),
                format!("{} of reading, out {out}.", reading(doc.reading_min)),
            ),
        };
        vec![highlight(
            self.id(),
            Subject::new("post", &doc.slug),
            value,
            facts,
            headline,
            body,
            Some(read_post(&doc.slug)),
        )]
    }
}

/// How much there is to read in all.
pub struct ReadingInAll;

impl Detector<InsightInput> for ReadingInAll {
    fn id(&self) -> &'static str {
        "reading_in_all"
    }

    fn describes(&self) -> &'static str {
        "How long everything you have published takes to read."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let minutes: Vec<i32> = posts(input, Status::Published)
            .map(|doc| doc.reading_min)
            .collect();
        let count = minutes.len() as u64;
        if count == 0 {
            return Vec::new();
        }
        let total: i32 = minutes.iter().sum();
        let mut facts = vec![
            Fact::new(
                "takes to read",
                reading(total),
                "sum of documents.reading_min, published posts",
            ),
            Fact::new("published posts", count, "published posts"),
        ];
        let body = if count == 1 {
            "All of it in your first post.".to_owned()
        } else {
            let each = reading((f64::from(total) / count as f64).round() as i32);
            facts.push(Fact::new(
                "one post",
                each.clone(),
                "the sum over the published posts",
            ));
            format!("{count} posts, about {each} each.")
        };
        vec![highlight(
            self.id(),
            Subject::new("site", "reading"),
            STANDING,
            facts,
            format!("You have published {} of reading", reading(total)),
            body,
            None,
        )]
    }
}

/// The longest published post.
pub struct LongestPost;

impl Detector<InsightInput> for LongestPost {
    fn id(&self) -> &'static str {
        "longest_post"
    }

    fn describes(&self) -> &'static str {
        "The longest post you have published."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        if posts(input, Status::Published).nth(1).is_none() {
            return Vec::new();
        }
        let longest = posts(input, Status::Published).max_by_key(|doc| doc.reading_min);
        longest
            .map(|doc| {
                highlight(
                    self.id(),
                    Subject::new("post", &doc.slug),
                    STANDING,
                    vec![title_fact(&doc.title), reading_fact(doc)],
                    format!("“{}” is your longest post", doc.title),
                    format!("{} of reading.", reading(doc.reading_min)),
                    Some(read_post(&doc.slug)),
                )
            })
            .into_iter()
            .collect()
    }
}

/// The post it all began with.
pub struct FirstPost;

impl Detector<InsightInput> for FirstPost {
    fn id(&self) -> &'static str {
        "first_post"
    }

    fn describes(&self) -> &'static str {
        "The first post you published here, and how many followed."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let dated = published(input);
        let [(first, _), later @ ..] = dated.as_slice() else {
            return Vec::new();
        };
        if later.is_empty() {
            return Vec::new();
        }
        let followed = later.len();
        let posts = if followed == 1 {
            "post has"
        } else {
            "posts have"
        };
        vec![highlight(
            self.id(),
            Subject::new("post", &first.slug),
            STANDING,
            vec![
                title_fact(&first.title),
                Fact::new(
                    "posts since",
                    followed as u64,
                    "published posts with a later published_at",
                ),
            ],
            format!("It began with “{}”", first.title),
            format!("{followed} {posts} followed it."),
            Some(read_post(&first.slug)),
        )]
    }
}

/// An empty page to start on, the one thing that is always there.
pub struct NextPost;

impl Detector<InsightInput> for NextPost {
    fn id(&self) -> &'static str {
        "next_post"
    }

    fn describes(&self) -> &'static str {
        "A way to start the next post, when there is nothing else to say."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let (subject, facts, headline, body) = match published(input).last() {
            Some((doc, _)) => (
                doc.slug.as_str(),
                vec![title_fact(&doc.title)],
                "Room for the next post",
                format!("“{}” was the last one out.", doc.title),
            ),
            None => (
                "",
                Vec::new(),
                "Room for the first post",
                "A title and a few lines are enough to begin.".to_owned(),
            ),
        };
        vec![highlight(
            self.id(),
            // By the post before it, so a new one makes it a new card.
            Subject::new("after", subject),
            LAST,
            facts,
            headline.to_owned(),
            body,
            Some(Action {
                label: "Start writing".to_owned(),
                href: "/admin/new".to_owned(),
            }),
        )]
    }
}

#[cfg(test)]
mod tests {
    use agent_insights::verify;
    use time::macros::datetime;

    use super::super::analytics::{AnalyticsFacts, DayViews, PostDepth};
    use super::super::pack::tests::{NOW, doc, input};
    use super::*;
    use crate::domain::DepthCounts;

    fn all(input: &InsightInput) -> Vec<Finding> {
        detectors()
            .iter()
            .flat_map(|detector| detector.detect(input, NOW))
            .collect()
    }

    fn out(slug: &str, days_ago: i64, reading_min: i32) -> DocFact {
        let mut post = doc(slug, Status::Published);
        post.published_at = Some(NOW - Duration::days(days_ago));
        post.reading_min = reading_min;
        post
    }

    fn traffic(slug: &str, days_ago: i64, recent: i64, prior: i64) -> PostTraffic {
        PostTraffic {
            slug: slug.to_owned(),
            title: format!("Title of {slug}"),
            published_at: NOW - Duration::days(days_ago),
            recent,
            prior,
        }
    }

    fn busy_site() -> InsightInput {
        let mut draft = doc("draft", Status::Draft);
        draft.updated_at = NOW - Duration::days(3);
        let mut scheduled = doc("soon", Status::Scheduled);
        scheduled.scheduled_at = Some(datetime!(2026-12-26 09:00 UTC));
        InsightInput {
            analytics: AnalyticsFacts {
                history_days: 60,
                daily_views: (1..=56)
                    .map(|back| DayViews {
                        day: (NOW - Duration::days(back)).date(),
                        views: if back <= 28 { 3 } else { 2 },
                    })
                    .collect(),
                posts: vec![traffic("old", 400, 23, 20), traffic("new", 3, 34, 0)],
                depth: vec![PostDepth {
                    slug: "old".to_owned(),
                    title: "Title of old".to_owned(),
                    views: 40,
                    depth: DepthCounts {
                        measured: 40,
                        past_quarter: 36,
                        past_half: 32,
                        past_three_quarters: 30,
                        reached_end: 28,
                        finished: 25,
                    },
                    most_reread_section: None,
                }],
                ..AnalyticsFacts::default()
            },
            ..input(vec![
                out("old", 400, 24),
                out("new", 3, 11),
                draft,
                scheduled,
            ])
        }
    }

    #[test]
    fn one_post_is_enough_for_three_cards_on_both_surfaces() {
        let found = all(&input(vec![out("only", 3, 5)]));
        for surface in FILLED {
            let cards = found
                .iter()
                .filter(|finding| finding.surfaces.iter().any(|on| on == surface))
                .count();
            assert_eq!(cards, 3, "{surface}");
        }
    }

    #[test]
    fn an_empty_site_is_invited_to_write_its_first_post() {
        let found = all(&input(Vec::new()));
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].headline, "Room for the first post");
    }

    #[test]
    fn a_busy_site_has_something_from_every_check() {
        let found = all(&busy_site());
        for detector in detectors() {
            assert!(
                found
                    .iter()
                    .any(|finding| finding.detector == detector.id()),
                "{} said nothing",
                detector.id()
            );
        }
    }

    #[test]
    fn every_number_and_title_said_is_one_of_the_facts() {
        for finding in all(&busy_site()) {
            assert_eq!(finding.severity, Severity::Calm);
            for text in [&finding.headline, &finding.body] {
                assert!(verify(text, &finding.facts), "{}: {text}", finding.detector);
            }
        }
    }

    #[test]
    fn a_fading_or_hardly_opened_post_is_not_called_still_read() {
        let mut site = busy_site();
        site.analytics.posts = vec![traffic("fading", 400, 20, 50), traffic("quiet", 400, 2, 1)];
        assert!(StillRead.detect(&site, NOW).is_empty());
    }

    #[test]
    fn four_weeks_with_fewer_views_are_not_mentioned() {
        let mut site = busy_site();
        site.analytics.daily_views.iter_mut().for_each(|day| {
            day.views = if day.day > (NOW - Duration::days(29)).date() {
                1
            } else {
                5
            };
        });
        assert!(ViewsRising.detect(&site, NOW).is_empty());
    }

    #[test]
    fn a_long_read_is_said_in_hours() {
        assert_eq!(reading(1), "1 minute");
        assert_eq!(reading(89), "89 minutes");
        assert_eq!(reading(90), "2 hours");
        assert_eq!(reading(540), "9 hours");
    }
}
