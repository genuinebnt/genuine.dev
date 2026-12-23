//! The detectors about the assistant itself (docs/AGENT-PLAN.md §38, last row): where its money goes, memories waiting for
//! approval, tool calls that fail, and runs that end badly. They read the run log and the usage log, never what a run
//! said, so they hold nothing a stranger wrote.
//!
//! Not built: "evals that regressed" and "accepted share of proposals". No eval results are stored anywhere to read, and
//! a proposal's outcome is not recorded per proposal; both need their own tables first (§8.6, §24).

use agent_insights::{Action, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use super::pack::InsightInput;
use crate::domain::AiGroup;
use crate::error::AppError;
use crate::infra::agent::failure_causes::{describe, is_provider_fault};

/// One feature's share of this month's AI spend.
#[derive(Debug, Clone, PartialEq)]
pub struct FeatureCost {
    pub feature: String,
    pub usd: f64,
}

/// What the assistant detectors read.
#[derive(Debug, Clone, Default)]
pub struct AssistantFacts {
    /// Month to date, biggest first.
    pub feature_costs: Vec<FeatureCost>,
    /// Memories proposed and not yet approved or rejected, and the age in days of the oldest.
    pub memories_waiting: i64,
    pub oldest_memory_days: i64,
    /// Tool calls that ended in the last 14 days, and how many of them failed.
    pub tool_calls: i64,
    pub tool_failures: i64,
    /// Runs that ended in the last 14 days, and how many of them failed.
    pub runs_ended: i64,
    pub runs_failed: i64,
    /// The owner's runs of the last 30 days that ended badly, grouped by why, most common first.
    pub failure_clusters: Vec<FailureCluster>,
}

/// Runs that ended badly for the same reason (docs/AGENT-PLAN.md §63 H3).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FailureCluster {
    /// The stored cause, see `infra::agent::failure_causes`.
    pub cause: String,
    pub runs: i64,
}

const SCREENS: [&str; 2] = ["articles", "home"];

fn screens() -> Vec<String> {
    SCREENS.iter().map(|screen| (*screen).to_owned()).collect()
}

/// Most of this month's AI money went to one feature.
pub struct CostFocus;

const COST_MIN_USD: f64 = 1.0;
const COST_SHARE: f64 = 0.6;

impl Detector<InsightInput> for CostFocus {
    fn id(&self) -> &'static str {
        "ai_cost_focus"
    }

    fn describes(&self) -> &'static str {
        "One feature took over 60% of this month's AI spend, once it passes a dollar."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let costs = &input.assistant.feature_costs;
        let total: f64 = costs.iter().map(|cost| cost.usd).sum();
        let Some(top) = costs.first() else {
            return Vec::new();
        };
        if total < COST_MIN_USD || top.usd < COST_SHARE * total {
            return Vec::new();
        }
        let percent = (top.usd / total * 100.0).round() as u64;
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "ai-cost-focus"),
            severity: Severity::Note,
            facts: vec![
                Fact::new("feature", top.feature.clone(), "ai_calls.feature"),
                Fact::new(
                    "its share of the month's spend, percent",
                    percent,
                    "ai_calls.cost_usd by feature, month to date",
                ),
                Fact::new(
                    "spent this month (USD)",
                    format!("{total:.2}"),
                    "sum of ai_calls.cost_usd since the first of the month",
                ),
            ],
            headline: format!("{percent}% of this month's AI spend is {}", top.feature),
            body: format!(
                "${total:.2} is spent so far; a smaller model or a tighter limit on that feature saves most."
            ),
            action: Some(Action {
                label: "See what used it".to_owned(),
                href: "/admin/analytics/ai".to_owned(),
            }),
            ask: None,
            surfaces: vec!["articles".to_owned(), "home".to_owned(), "ai".to_owned()],
            value: 0.4,
            confidence: 0.9,
            valid_until: None,
        }]
    }
}

/// Memories the assistant proposed and nobody answered.
pub struct MemoriesWaiting;

const MEMORY_WAITING_DAYS: i64 = 3;

impl Detector<InsightInput> for MemoriesWaiting {
    fn id(&self) -> &'static str {
        "memories_waiting"
    }

    fn describes(&self) -> &'static str {
        "The assistant proposed memories that have waited three days for you to approve or reject."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let assistant = &input.assistant;
        if assistant.memories_waiting == 0 || assistant.oldest_memory_days < MEMORY_WAITING_DAYS {
            return Vec::new();
        }
        let count = assistant.memories_waiting;
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "memories-waiting"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "memories waiting",
                    count,
                    "agent_memories where state is proposed",
                ),
                Fact::new(
                    "days the oldest has waited",
                    assistant.oldest_memory_days,
                    "now() - agent_memories.created_at",
                ),
            ],
            headline: format!(
                "{count} {} for your approval",
                if count == 1 {
                    "memory waits"
                } else {
                    "memories wait"
                }
            ),
            body: "The assistant only uses a memory once you allow it.".to_owned(),
            action: Some(Action {
                label: "Open memory".to_owned(),
                href: "/admin/assistant/memory".to_owned(),
            }),
            ask: None,
            surfaces: screens(),
            value: 0.4,
            confidence: 1.0,
            valid_until: None,
        }]
    }
}

/// Tool calls that fail often, and runs that end badly.
pub struct RunFailures;

const FAILURE_MIN_CALLS: i64 = 20;
const FAILURE_SHARE: f64 = 0.25;
const RUNS_MIN: i64 = 8;
const RUNS_FAILED_SHARE: f64 = 0.3;

impl Detector<InsightInput> for RunFailures {
    fn id(&self) -> &'static str {
        "run_failures"
    }

    fn describes(&self) -> &'static str {
        "A quarter of the assistant's tool calls, or a third of its runs, failed in the last two weeks."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let assistant = &input.assistant;
        let tools_bad = assistant.tool_calls >= FAILURE_MIN_CALLS
            && assistant.tool_failures as f64 >= FAILURE_SHARE * assistant.tool_calls as f64;
        let runs_bad = assistant.runs_ended >= RUNS_MIN
            && assistant.runs_failed as f64 >= RUNS_FAILED_SHARE * assistant.runs_ended as f64;
        let (headline, body, facts) = match (tools_bad, runs_bad) {
            (true, _) => (
                format!(
                    "{} of {} tool calls failed",
                    assistant.tool_failures, assistant.tool_calls
                ),
                "In the last two weeks; the run log names the kind of failure.".to_owned(),
                vec![
                    Fact::new(
                        "tool calls that failed",
                        assistant.tool_failures,
                        "agent_run_steps, tool_result with status err",
                    ),
                    Fact::new(
                        "tool calls in all",
                        assistant.tool_calls,
                        "agent_run_steps, tool_result, 14 days",
                    ),
                ],
            ),
            (false, true) => (
                format!(
                    "{} of {} assistant runs failed",
                    assistant.runs_failed, assistant.runs_ended
                ),
                "In the last two weeks; open the runs to see where each stopped.".to_owned(),
                vec![
                    Fact::new(
                        "runs that failed",
                        assistant.runs_failed,
                        "agent_runs.state, 14 days",
                    ),
                    Fact::new(
                        "runs that ended",
                        assistant.runs_ended,
                        "agent_runs.state, 14 days",
                    ),
                ],
            ),
            (false, false) => return Vec::new(),
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "run-failures"),
            severity: Severity::Warn,
            facts,
            headline,
            body,
            action: Some(Action {
                label: "Open the assistant".to_owned(),
                href: "/admin/assistant".to_owned(),
            }),
            ask: None,
            surfaces: screens(),
            value: 0.6,
            confidence: 0.8,
            valid_until: None,
        }]
    }
}

/// Runs that keep ending the same way.
pub struct FailureClusters;

/// Fewer than this is bad luck, not a pattern; a personal assistant runs a handful of times a day.
pub const CLUSTER_MIN_RUNS: i64 = 3;
const CLUSTER_WARN_RUNS: i64 = 6;

impl Detector<InsightInput> for FailureClusters {
    fn id(&self) -> &'static str {
        "failure_clusters"
    }

    fn describes(&self) -> &'static str {
        "Three or more of your assistant runs in a month ended for the same reason; a test case is drafted when a test could catch it."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .assistant
            .failure_clusters
            .iter()
            .filter(|cluster| cluster.runs >= CLUSTER_MIN_RUNS)
            .map(|cluster| {
                let next = next_step(cluster);
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("failure-cluster", cluster.cause.clone()),
                    severity: if cluster.runs >= CLUSTER_WARN_RUNS {
                        Severity::Warn
                    } else {
                        Severity::Note
                    },
                    facts: vec![Fact::new(
                        "runs that ended this way",
                        cluster.runs,
                        "agent_runs.cause, 30 days, your own runs",
                    )],
                    headline: next.headline,
                    body: next.body.to_owned(),
                    action: Some(Action {
                        label: next.label.to_owned(),
                        href: next.href.to_owned(),
                    }),
                    ask: None,
                    surfaces: screens(),
                    value: 0.5,
                    confidence: 0.9,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// What a failure cluster's card says and where it leads.
struct NextStep {
    headline: String,
    body: &'static str,
    label: &'static str,
    href: &'static str,
}

fn next_step(cluster: &FailureCluster) -> NextStep {
    let why = describe(&cluster.cause);
    if !is_provider_fault(&cluster.cause) {
        return NextStep {
            headline: format!("{} assistant runs ended the same way: {why}", cluster.runs),
            body: "A test case was drafted from your newest question that ended this way. Keep it or dismiss it under Settings, AI, Overview.",
            label: "See the test case",
            href: "/admin/settings/ai#quality",
        };
    }
    let (body, label, href) = match cluster.cause.as_str() {
        "model:rate_limited" => (
            "Nothing is broken: a key allows only so many requests. The AI page shows what used them.",
            "See AI use",
            "/admin/analytics/ai",
        ),
        "model:auth" => (
            "The assistant cannot answer until the key is right.",
            "Check the key",
            "/admin/settings/ai",
        ),
        _ => (
            "The log shows what each request got back.",
            "Open the AI log",
            "/admin/analytics/ai?view=log",
        ),
    };
    NextStep {
        headline: format!("{} assistant runs stopped: {why}", cluster.runs),
        body,
        label,
        href,
    }
}

/// The assistant detectors, in the order the settings screen lists them.
pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(CostFocus),
        Box::new(MemoriesWaiting),
        Box::new(RunFailures),
        Box::new(FailureClusters),
    ]
}

/// Reads the usage log, the memories and the run log.
pub async fn gather(pool: &PgPool, now: OffsetDateTime) -> Result<AssistantFacts, AppError> {
    let (features, groups) = AiGroup::columns();
    let costs: Vec<(String, f64)> = sqlx::query_as(
        "select g.grp, sum(c.cost_usd)::float8 from ai_calls c \
         join unnest($2::text[], $3::text[]) as g(feature, grp) on g.feature = c.feature \
         where c.created_at >= date_trunc('month', $1::timestamptz) and c.cost_usd is not null \
         group by g.grp order by 2 desc",
    )
    .bind(now)
    .bind(features)
    .bind(groups)
    .fetch_all(pool)
    .await?;
    let memories: (i64, Option<OffsetDateTime>) = sqlx::query_as(
        "select count(*)::int8, min(created_at) from agent_memories \
         where state = 'proposed' and trashed_at is null",
    )
    .fetch_one(pool)
    .await?;
    let since = now - Duration::days(14);
    let tools: (i64, i64) = sqlx::query_as(
        "select count(*)::int8, count(*) filter (where payload #>> '{event,outcome,status}' = 'err')::int8 \
         from agent_run_steps where kind = 'tool_result' and recorded_at >= $1",
    )
    .bind(since)
    .fetch_one(pool)
    .await?;
    let runs: (i64, i64) = sqlx::query_as(
        "select count(*)::int8, count(*) filter (where state = 'failed')::int8 \
         from agent_runs where state <> 'running' and created_at >= $1",
    )
    .bind(since)
    .fetch_one(pool)
    .await?;
    let clusters: Vec<(String, i64)> = sqlx::query_as(
        "select cause, count(*)::int8 from agent_runs \
         where audience = 'admin' and cause is not null and created_at >= $1 \
         group by cause order by 2 desc, cause",
    )
    .bind(now - Duration::days(30))
    .fetch_all(pool)
    .await?;
    Ok(AssistantFacts {
        failure_clusters: clusters
            .into_iter()
            .map(|(cause, runs)| FailureCluster { cause, runs })
            .collect(),
        feature_costs: costs
            .into_iter()
            .map(|(group, usd)| FeatureCost {
                feature: AiGroup::by_key(&group)
                    .map_or(group.clone(), |known| known.name.to_owned()),
                usd,
            })
            .collect(),
        memories_waiting: memories.0,
        oldest_memory_days: memories
            .1
            .map_or(0, |oldest| (now - oldest).whole_days().max(0)),
        tool_calls: tools.0,
        tool_failures: tools.1,
        runs_ended: runs.0,
        runs_failed: runs.1,
    })
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn with(facts: AssistantFacts) -> InsightInput {
        InsightInput {
            assistant: facts,
            ..InsightInput::default()
        }
    }

    fn cost(feature: &str, usd: f64) -> FeatureCost {
        FeatureCost {
            feature: feature.into(),
            usd,
        }
    }

    #[test]
    fn one_feature_dominating_a_real_spend_is_named() {
        let facts = AssistantFacts {
            feature_costs: vec![cost("Assistant", 3.0), cost("Rewrite", 1.0)],
            ..AssistantFacts::default()
        };
        let found = CostFocus.detect(&with(facts), NOW);
        assert_eq!(
            found[0].headline,
            "75% of this month's AI spend is Assistant"
        );
        let even = AssistantFacts {
            feature_costs: vec![cost("a", 2.0), cost("b", 2.0)],
            ..AssistantFacts::default()
        };
        assert!(CostFocus.detect(&with(even), NOW).is_empty());
        let small = AssistantFacts {
            feature_costs: vec![cost("a", 0.5)],
            ..AssistantFacts::default()
        };
        assert!(CostFocus.detect(&with(small), NOW).is_empty());
    }

    #[test]
    fn a_memory_waits_three_days_before_it_is_raised() {
        let facts = |days| AssistantFacts {
            memories_waiting: 2,
            oldest_memory_days: days,
            ..AssistantFacts::default()
        };
        assert!(MemoriesWaiting.detect(&with(facts(1)), NOW).is_empty());
        assert_eq!(
            MemoriesWaiting.detect(&with(facts(4)), NOW)[0].headline,
            "2 memories wait for your approval"
        );
    }

    #[test]
    fn failures_need_a_real_sample_and_a_real_share() {
        let tools = |calls, failed| AssistantFacts {
            tool_calls: calls,
            tool_failures: failed,
            ..AssistantFacts::default()
        };
        assert!(RunFailures.detect(&with(tools(10, 9)), NOW).is_empty());
        assert!(RunFailures.detect(&with(tools(40, 5)), NOW).is_empty());
        assert_eq!(
            RunFailures.detect(&with(tools(40, 14)), NOW)[0].headline,
            "14 of 40 tool calls failed"
        );
        let runs = AssistantFacts {
            runs_ended: 10,
            runs_failed: 4,
            ..AssistantFacts::default()
        };
        assert_eq!(
            RunFailures.detect(&with(runs), NOW)[0].headline,
            "4 of 10 assistant runs failed"
        );
    }

    #[test]
    fn every_sentence_uses_only_numbers_and_names_its_facts_contain() {
        let data = with(AssistantFacts {
            feature_costs: vec![cost("Assistant", 3.0), cost("Rewrite", 1.0)],
            memories_waiting: 2,
            oldest_memory_days: 4,
            tool_calls: 40,
            tool_failures: 14,
            ..AssistantFacts::default()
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

    fn cluster(cause: &str, runs: i64) -> FailureCluster {
        FailureCluster {
            cause: cause.into(),
            runs,
        }
    }

    #[test]
    fn two_runs_ending_the_same_way_are_luck_and_three_are_a_pattern_to_read() {
        let few = AssistantFacts {
            failure_clusters: vec![cluster("budget:steps", 2)],
            ..AssistantFacts::default()
        };
        assert!(FailureClusters.detect(&with(few), NOW).is_empty());

        let some = AssistantFacts {
            failure_clusters: vec![cluster("budget:steps", 3)],
            ..AssistantFacts::default()
        };
        let found = FailureClusters.detect(&with(some), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].severity, Severity::Note);
        assert_eq!(
            found[0].headline,
            "3 assistant runs ended the same way: it used every step it was allowed"
        );
    }

    #[test]
    fn a_cluster_that_keeps_growing_is_worth_a_notification() {
        let many = AssistantFacts {
            failure_clusters: vec![cluster("model:rate_limited", 7)],
            ..AssistantFacts::default()
        };
        let found = FailureClusters.detect(&with(many), NOW);
        assert_eq!(found[0].severity, Severity::Warn);
    }

    #[test]
    fn runs_the_provider_refused_lead_to_the_ai_use_and_not_to_a_test_case() {
        let refused = AssistantFacts {
            failure_clusters: vec![cluster("model:rate_limited", 3)],
            ..AssistantFacts::default()
        };
        let found = FailureClusters.detect(&with(refused), NOW).remove(0);
        assert_eq!(
            found.headline,
            "3 assistant runs stopped: the AI key hit its request limit"
        );
        assert_eq!(
            found.action.map(|action| action.href).as_deref(),
            Some("/admin/analytics/ai")
        );
    }
}
