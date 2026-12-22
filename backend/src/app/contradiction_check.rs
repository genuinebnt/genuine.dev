//! Checking a draft against the author's other published posts (docs/AGENT-PLAN.md §34 W5).
//!
//! The rules in `render::claims::compare` pick the pairs of sentences that are about the same thing and give different
//! figures, or flatly say the opposite. A *judge* is then asked, in a fresh context, whether the two really disagree; it sees only the two sentences
//! and its answer counts only as far as the words it quotes are really in them. Without a model every pair is shown as
//! "possible, you decide". Nothing here edits a post.

use render::claims::compare::{Difference, candidates};
use render::claims::evidence::sentence_containing;
use render::claims::{Claim, extract};
use serde::{Deserialize, Serialize};

use crate::app::ports::{AiMessage, AiRequest, DocumentIndexRepository, Role, TextModel};
use crate::cpu;
use crate::error::AppError;

/// The most pairs one check sends to the judge: each is a model call.
const MAX_PAIRS: usize = 8;
const JUDGE_MAX_TOKENS: u32 = 300;

/// How sure the check is that two sentences disagree.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Standing {
    /// The judge said they cannot both be true and quoted the words that show it.
    Contradicts,
    /// Same subject, and a different figure or the opposite statement; nobody has decided whether they really disagree.
    Possible,
}

/// One sentence of the draft next to one of another post.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Comparison {
    pub standing: Standing,
    /// Why the rules put the two side by side.
    pub difference: Difference,
    /// `Claim::id` of the draft's sentence.
    pub claim: String,
    pub mine: String,
    /// The post the other sentence is in.
    pub post_slug: String,
    pub post_title: String,
    pub theirs: String,
    /// The words of `mine` and `theirs` that disagree, when the judge named them.
    pub mine_quote: Option<String>,
    pub theirs_quote: Option<String>,
}

/// What the check found: the disagreements worth a look, and how many pairs it weighed to get there.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Report {
    pub comparisons: Vec<Comparison>,
    pub weighed: usize,
    /// Whether a model judged the pairs; false means every `Possible` is untested.
    pub judged: bool,
}

/// Compares `draft` with the claims of every other published document in `index`.
pub async fn compare_with_others<I: DocumentIndexRepository, M: TextModel>(
    draft: &str,
    own_slug: &str,
    index: &I,
    model: Option<&M>,
) -> Result<Report, AppError> {
    let others = index.published_claims_except(own_slug).await?;
    let their_claims: Vec<Claim> = others.iter().map(|other| other.claim.clone()).collect();
    let (mine, pairs) = cpu::in_place(|| {
        let mine = extract(draft);
        let pairs = candidates(&mine, &their_claims, MAX_PAIRS);
        (mine, pairs)
    });
    let weighed = pairs.len();
    let mut comparisons = Vec::new();
    for pair in pairs {
        let (claim, other) = (&mine[pair.mine], &others[pair.theirs]);
        let comparison = |standing, mine_quote, theirs_quote| Comparison {
            standing,
            difference: pair.difference,
            claim: claim.id.clone(),
            mine: claim.text.clone(),
            post_slug: other.slug.clone(),
            post_title: other.title.clone(),
            theirs: other.claim.text.clone(),
            mine_quote,
            theirs_quote,
        };
        let Some(model) = model else {
            comparisons.push(comparison(Standing::Possible, None, None));
            continue;
        };
        match ask_judge(&claim.text, &other.claim.text, model).await {
            Some(Judgement::Contradicts {
                mine_quote,
                theirs_quote,
            }) => {
                comparisons.push(comparison(
                    Standing::Contradicts,
                    Some(mine_quote),
                    Some(theirs_quote),
                ));
            }
            Some(Judgement::Consistent) => {}
            // The model failed or quoted words that are not there: the pair is still worth a look.
            None => comparisons.push(comparison(Standing::Possible, None, None)),
        }
    }
    Ok(Report {
        comparisons,
        weighed,
        judged: model.is_some(),
    })
}

#[derive(Debug, PartialEq, Eq)]
enum Judgement {
    Contradicts {
        mine_quote: String,
        theirs_quote: String,
    },
    /// Both can be true, or they are about different things.
    Consistent,
}

const JUDGE_SYSTEM: &str = "You compare TWO sentences from two different blog posts by the same author. You see nothing else. \
    Decide whether they cannot both be true at once. Different figures are NOT a contradiction when the sentences measure \
    different things (another machine, version, load or year). Answer with ONLY a JSON object: \
    {\"verdict\": \"contradicts\" | \"consistent\" | \"unrelated\", \"a_quote\": words copied EXACTLY from sentence A that disagree, \
    \"b_quote\": words copied EXACTLY from sentence B that disagree}. Quotes are required for \"contradicts\" and null \
    otherwise. Never invent a quote; when unsure answer consistent.";

async fn ask_judge<M: TextModel>(mine: &str, theirs: &str, model: &M) -> Option<Judgement> {
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: JUDGE_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: format!("Sentence A: {mine}\n\nSentence B: {theirs}\n"),
                },
            ],
            max_tokens: JUDGE_MAX_TOKENS,
        })
        .await
        .map_err(|error| tracing::warn!(%error, "the contradiction judge could not be asked"))
        .ok()?;
    parse_judgement(&answer.text, mine, theirs)
}

/// The judge's answer, or `None` when it was not understood or a quote is not in the sentence it claims to be from.
fn parse_judgement(answer: &str, mine: &str, theirs: &str) -> Option<Judgement> {
    #[derive(Deserialize)]
    struct Answer {
        verdict: String,
        #[serde(default)]
        a_quote: Option<String>,
        #[serde(default)]
        b_quote: Option<String>,
    }
    let start = answer.find('{')?;
    let end = answer.rfind('}')?;
    let parsed: Answer = serde_json::from_str(answer.get(start..=end)?).ok()?;
    match parsed.verdict.as_str() {
        "consistent" | "unrelated" => Some(Judgement::Consistent),
        "contradicts" => {
            let mine_quote = parsed.a_quote?;
            let theirs_quote = parsed.b_quote?;
            // The quote guard: a contradiction is only reported with the sentences' own words.
            (sentence_containing(mine, &mine_quote).is_some()
                && sentence_containing(theirs, &theirs_quote).is_some())
            .then_some(Judgement::Contradicts {
                mine_quote,
                theirs_quote,
            })
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::ports::{AiUsage, IndexedClaim, ModelAnswer};
    use std::sync::Mutex;
    use uuid::Uuid;

    use render::claims::Claim as RenderClaim;
    use render::{CodeBlock, WikiLinkRef};

    struct Corpus(Vec<IndexedClaim>);

    impl DocumentIndexRepository for Corpus {
        async fn replace_outgoing(&self, _: Uuid, _: &[WikiLinkRef]) -> Result<(), AppError> {
            Ok(())
        }
        async fn replace_code_blocks(&self, _: Uuid, _: &[CodeBlock]) -> Result<(), AppError> {
            Ok(())
        }
        async fn replace_claims(&self, _: Uuid, _: &[RenderClaim]) -> Result<(), AppError> {
            Ok(())
        }
        async fn published_claims_except(&self, own: &str) -> Result<Vec<IndexedClaim>, AppError> {
            Ok(self.0.iter().filter(|c| c.slug != own).cloned().collect())
        }
        async fn slugs_linking_to(&self, _: &str) -> Result<Vec<String>, AppError> {
            Ok(Vec::new())
        }
    }

    struct Judge(&'static str, Mutex<usize>);

    impl TextModel for Judge {
        async fn complete(&self, _: AiRequest) -> Result<ModelAnswer, AppError> {
            *self.1.lock().expect("lock") += 1;
            Ok(ModelAnswer {
                text: self.0.to_owned(),
                usage: AiUsage::default(),
            })
        }
    }

    fn judge(answer: &'static str) -> Judge {
        Judge(answer, Mutex::new(0))
    }

    const MINE: &str = "The lock-free queue handled 70% more writes than the mutex version.";
    const THEIRS: &str =
        "In the benchmark the lock-free queue handled 40% more writes than the mutex version.";

    fn corpus() -> Corpus {
        let claim = extract(THEIRS).remove(0);
        let other =
            extract("The scheduler reduced context switches by 12% across the whole fleet.")
                .remove(0);
        Corpus(vec![
            IndexedClaim {
                slug: "queues".into(),
                title: "Queues".into(),
                claim,
            },
            IndexedClaim {
                slug: "scheduler".into(),
                title: "Scheduler".into(),
                claim: other,
            },
        ])
    }

    #[tokio::test]
    async fn without_a_model_a_candidate_is_possible_and_untested() {
        let report = compare_with_others::<_, Judge>(MINE, "draft", &corpus(), None)
            .await
            .unwrap();
        assert!(!report.judged);
        assert_eq!(report.comparisons.len(), 1);
        assert_eq!(report.comparisons[0].standing, Standing::Possible);
        assert_eq!(report.comparisons[0].post_slug, "queues");
    }

    #[tokio::test]
    async fn a_contradiction_is_reported_with_the_words_it_quotes() {
        let model = judge(
            r#"{"verdict":"contradicts","a_quote":"70% more writes","b_quote":"40% more writes"}"#,
        );
        let report = compare_with_others(MINE, "draft", &corpus(), Some(&model))
            .await
            .unwrap();
        let found = &report.comparisons[0];
        assert_eq!(found.standing, Standing::Contradicts);
        assert_eq!(found.mine_quote.as_deref(), Some("70% more writes"));
        assert_eq!(found.theirs_quote.as_deref(), Some("40% more writes"));
    }

    #[tokio::test]
    async fn a_quote_that_is_not_in_the_sentence_downgrades_to_possible() {
        let model = judge(
            r#"{"verdict":"contradicts","a_quote":"90% more writes","b_quote":"40% more writes"}"#,
        );
        let report = compare_with_others(MINE, "draft", &corpus(), Some(&model))
            .await
            .unwrap();
        assert_eq!(report.comparisons[0].standing, Standing::Possible);
        assert_eq!(report.comparisons[0].mine_quote, None);
    }

    #[tokio::test]
    async fn a_pair_the_judge_calls_consistent_is_left_out() {
        let model = judge(r#"{"verdict":"consistent","a_quote":null,"b_quote":null}"#);
        let report = compare_with_others(MINE, "draft", &corpus(), Some(&model))
            .await
            .unwrap();
        assert!(report.comparisons.is_empty());
        assert_eq!(report.weighed, 1);
    }

    #[tokio::test]
    async fn the_post_being_edited_is_never_compared_with_itself() {
        let report = compare_with_others::<_, Judge>(MINE, "queues", &corpus(), None)
            .await
            .unwrap();
        assert!(report.comparisons.is_empty());
    }

    #[tokio::test]
    async fn a_judge_that_cannot_be_read_leaves_the_pair_possible() {
        let model = judge("I think they differ.");
        let report = compare_with_others(MINE, "draft", &corpus(), Some(&model))
            .await
            .unwrap();
        assert_eq!(report.comparisons[0].standing, Standing::Possible);
    }
}
