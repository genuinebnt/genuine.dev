//! Checking one claim against the pages it cites (docs/AGENT-PLAN.md §34 W3).
//!
//! The rules in `render::claims::evidence` decide what they can. When the answer needs a reader (a study, an absolute, a
//! figure the page may word differently) a *verifier* is asked in a fresh context: it sees the claim and a few sentences
//! of the page, never the draft, and its answer counts only as far as the words it quotes are really on the page.

use render::claims::evidence::{Finding, Reason, Verdict, judge, nearest_sentences, unsourced};
use render::claims::{Claim, ClaimKind};
use serde::Serialize;

use crate::app::ports::{AiMessage, AiRequest, Role, SourceReader, TextModel};

/// The most pages one claim may send the checker to read.
const MAX_PAGES_PER_CLAIM: usize = 2;
/// How many of the page's nearest sentences the verifier is shown.
const EXCERPTS_FOR_VERIFIER: usize = 5;
const VERIFIER_MAX_TOKENS: u32 = 600;

/// Who decided the verdict.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DecidedBy {
    Rules,
    Verifier,
}

/// What came of checking one claim.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ClaimVerdict {
    pub claim: String,
    #[serde(flatten)]
    pub finding: Finding,
    /// The page the excerpt is from, or the one that was tried.
    pub source: Option<String>,
    pub by: DecidedBy,
}

/// Checks `claim` against the pages it cites. `model` is `None` when no model is configured: the rules still run.
pub async fn verify_claim<S: SourceReader, M: TextModel>(
    claim: &Claim,
    sources: &S,
    model: Option<&M>,
) -> ClaimVerdict {
    let addresses: Vec<&str> = claim
        .cited
        .iter()
        .map(String::as_str)
        .take(MAX_PAGES_PER_CLAIM)
        .collect();
    if addresses.is_empty() {
        return ClaimVerdict {
            claim: claim.id.clone(),
            finding: unsourced(),
            source: None,
            by: DecidedBy::Rules,
        };
    }
    let mut best: Option<ClaimVerdict> = None;
    for address in addresses {
        let verdict = match sources.read(address).await {
            Ok(page) => check_page(claim, address, &page, model).await,
            Err(unreadable) => ClaimVerdict {
                claim: claim.id.clone(),
                finding: Finding::unverifiable(Reason::PageUnreadable(unreadable.0), None),
                source: Some(address.to_owned()),
                by: DecidedBy::Rules,
            },
        };
        let done = verdict.finding.verdict() == Verdict::Supported;
        if best.as_ref().is_none_or(|kept| rank(&verdict) > rank(kept)) {
            best = Some(verdict);
        }
        if done {
            break;
        }
    }
    best.expect("at least one address was tried")
}

fn rank(verdict: &ClaimVerdict) -> u8 {
    match verdict.finding.verdict() {
        Verdict::Supported => 3,
        Verdict::Contradicted => 2,
        Verdict::Unsupported => 1,
        Verdict::Unverifiable => 0,
    }
}

async fn check_page<M: TextModel>(
    claim: &Claim,
    address: &str,
    page: &str,
    model: Option<&M>,
) -> ClaimVerdict {
    let by_rules = judge(claim, page);
    let needs_reader = match by_rules.reason() {
        Reason::NeedsReader => true,
        // A page that has the topic but not the figure may word it differently ("forty percent").
        Reason::NotOnPage => by_rules.excerpt().is_some() && claim.kind != ClaimKind::Quote,
        _ => false,
    };
    let finding = match model {
        Some(model) if needs_reader => ask_verifier(claim, page, model)
            .await
            .unwrap_or(by_rules.clone()),
        _ => by_rules.clone(),
    };
    let by = if finding == by_rules {
        DecidedBy::Rules
    } else {
        DecidedBy::Verifier
    };
    ClaimVerdict {
        claim: claim.id.clone(),
        finding,
        source: Some(address.to_owned()),
        by,
    }
}

const VERIFIER_SYSTEM: &str = "You check ONE claim from a blog post against sentences copied from the page it cites. \
    You see nothing else: not the post, not the author's intent. Decide whether the page's sentences say what the claim \
    says. Answer with ONLY a JSON object: {\"verdict\": \"supported\" | \"contradicted\" | \"unsupported\" | \"unverifiable\", \
    \"quote\": words copied EXACTLY from one of the sentences that justify the verdict, or null}. \
    \"supported\": a sentence says the same thing (a different wording or spelling of the same figure counts). \
    \"contradicted\": a sentence says something that cannot be true together with the claim. \
    \"unsupported\": the sentences are about the topic but do not say it. \
    \"unverifiable\": the sentences are too little to tell. Never invent a quote; when unsure answer unverifiable.";

fn verifier_prompt(claim: &Claim, excerpts: &[String]) -> String {
    let mut prompt = format!("Claim: {}\n\nSentences from the cited page:\n", claim.text);
    for (index, sentence) in excerpts.iter().enumerate() {
        prompt.push_str(&format!("{}. {sentence}\n", index + 1));
    }
    prompt
}

/// The verifier's verdict as the model would say it, or `None` when the model failed or was not understood.
async fn ask_verifier<M: TextModel>(claim: &Claim, page: &str, model: &M) -> Option<Finding> {
    let excerpts = nearest_sentences(claim, page, EXCERPTS_FOR_VERIFIER);
    if excerpts.is_empty() {
        return None;
    }
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: VERIFIER_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: verifier_prompt(claim, &excerpts),
                },
            ],
            max_tokens: VERIFIER_MAX_TOKENS,
        })
        .await
        .map_err(|error| tracing::warn!(%error, "the claim verifier could not be asked"))
        .ok()?;
    let (verdict, quote) = parse_verifier_answer(&answer.text)?;
    Some(Finding::from_reader(verdict, quote.as_deref(), page))
}

/// `{"verdict": …, "quote": …}` from the model's reply, tolerating prose or a fence around it.
pub(crate) fn parse_verifier_answer(answer: &str) -> Option<(Verdict, Option<String>)> {
    #[derive(serde::Deserialize)]
    struct Answer {
        verdict: Verdict,
        #[serde(default)]
        quote: Option<String>,
    }
    let start = answer.find('{')?;
    let end = answer.rfind('}')?;
    let parsed: Answer = serde_json::from_str(answer.get(start..=end)?).ok()?;
    Some((parsed.verdict, parsed.quote))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::ports::{AiUsage, ModelAnswer, SourceUnreadable};
    use crate::error::AppError;
    use render::claims::extract;
    use std::collections::HashMap;
    use std::sync::Mutex;

    const PAGE: &str = "Benchmarks for a bounded lock-free queue. In our tests the lock-free queue handled forty percent more writes per second than the mutex-protected version with eight producers. \
        Tail latency at the 99th percentile fell sharply, and memory use at idle stayed flat across every run. The queue is bounded, so producers wait when it is full, \
        and the benchmark does not cover the unbounded variant that the later sections describe in detail for readers who want it. Each run was repeated five times to be sure.";

    struct Pages(HashMap<&'static str, Result<&'static str, &'static str>>);

    impl SourceReader for Pages {
        async fn read(&self, address: &str) -> Result<String, SourceUnreadable> {
            match self.0.get(address) {
                Some(Ok(text)) => Ok((*text).to_owned()),
                Some(Err(why)) => Err(SourceUnreadable((*why).to_owned())),
                None => Err(SourceUnreadable("not fetched".to_owned())),
            }
        }
    }

    struct Reader(Mutex<Vec<String>>, Result<&'static str, ()>);

    impl TextModel for Reader {
        async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError> {
            let user = request.messages.last().map(|m| m.content.clone());
            self.0.lock().expect("lock").push(user.unwrap_or_default());
            self.1
                .map(|text| ModelAnswer {
                    text: text.to_owned(),
                    usage: AiUsage::default(),
                })
                .map_err(|()| AppError::Ai("down".into()))
        }
    }

    fn claim(markdown: &str) -> Claim {
        extract(markdown).into_iter().next().expect("claim")
    }

    fn pages(entries: &[(&'static str, Result<&'static str, &'static str>)]) -> Pages {
        Pages(entries.iter().cloned().collect())
    }

    const NO_MODEL: Option<&Reader> = None;

    #[tokio::test]
    async fn a_claim_that_cites_nothing_is_unsupported_and_reads_nothing() {
        let verdict = verify_claim(
            &claim("It handled 40% more writes under load, we saw."),
            &pages(&[]),
            NO_MODEL,
        )
        .await;
        assert_eq!(verdict.finding.verdict(), Verdict::Unsupported);
        assert_eq!(verdict.finding.reason(), &Reason::NoSource);
        assert_eq!(verdict.source, None);
    }

    #[tokio::test]
    async fn the_figure_on_the_page_is_supported_by_the_rules_alone() {
        let page = "Intro. In our tests the queue handled 40 percent more writes per second than the mutex-protected version with eight producers. Latency fell. ".repeat(4);
        let leaked: &'static str = Box::leak(page.into_boxed_str());
        let asked = claim(
            "The queue handled 40% more writes per second than the mutex version, [see](https://a.example/p).",
        );
        let verdict = verify_claim(
            &asked,
            &pages(&[("https://a.example/p", Ok(leaked))]),
            NO_MODEL,
        )
        .await;
        assert_eq!(verdict.finding.verdict(), Verdict::Supported);
        assert_eq!(verdict.by, DecidedBy::Rules);
        assert_eq!(verdict.source.as_deref(), Some("https://a.example/p"));
    }

    #[tokio::test]
    async fn an_unreadable_page_is_unverifiable_with_the_reason() {
        let asked =
            claim("The queue handled 40% more writes under load, [see](https://a.example/p).");
        let verdict = verify_claim(
            &asked,
            &pages(&[("https://a.example/p", Err("the page timed out"))]),
            NO_MODEL,
        )
        .await;
        assert_eq!(verdict.finding.verdict(), Verdict::Unverifiable);
        assert_eq!(
            verdict.finding.reason(),
            &Reason::PageUnreadable("the page timed out".into())
        );
    }

    #[tokio::test]
    async fn the_verifier_decides_when_the_page_words_the_figure_differently_and_is_held_to_its_quote()
     {
        let asked = claim(
            "The queue handled 40% more writes per second than the mutex version, [see](https://a.example/p).",
        );
        let table = pages(&[("https://a.example/p", Ok(PAGE))]);
        let honest = Reader(
            Mutex::new(Vec::new()),
            Ok(
                "{\"verdict\":\"supported\",\"quote\":\"handled forty percent more writes per second\"}",
            ),
        );
        let verdict = verify_claim(&asked, &table, Some(&honest)).await;
        assert_eq!(verdict.finding.verdict(), Verdict::Supported);
        assert_eq!(verdict.by, DecidedBy::Verifier);
        let seen = honest.0.lock().expect("lock")[0].clone();
        assert!(
            seen.contains("Claim: The queue handled 40%")
                && !seen.contains("Tail latency at the 99th percentile fell sharply, and memory"),
            "{seen}"
        );

        let inventing = Reader(
            Mutex::new(Vec::new()),
            Ok("{\"verdict\":\"supported\",\"quote\":\"handled ninety percent more writes\"}"),
        );
        let verdict = verify_claim(&asked, &table, Some(&inventing)).await;
        assert_eq!(verdict.finding.verdict(), Verdict::Unverifiable);
        assert_eq!(verdict.finding.reason(), &Reason::ReaderQuoteNotOnPage);
    }

    #[tokio::test]
    async fn when_the_model_is_down_or_unreadable_the_rules_answer_stands() {
        let asked = claim(
            "The queue handled 40% more writes per second than the mutex version, [see](https://a.example/p).",
        );
        let table = pages(&[("https://a.example/p", Ok(PAGE))]);
        for model in [
            Reader(Mutex::new(Vec::new()), Err(())),
            Reader(Mutex::new(Vec::new()), Ok("I think it is fine.")),
        ] {
            let verdict = verify_claim(&asked, &table, Some(&model)).await;
            assert_eq!(verdict.finding.verdict(), Verdict::Unsupported);
            assert_eq!(verdict.by, DecidedBy::Rules);
        }
    }

    #[tokio::test]
    async fn two_cited_pages_report_the_best_and_stop_at_a_supporting_one() {
        let supporting = "Intro. In our tests the queue handled 40 percent more writes per second than the mutex-protected version with eight producers. Latency fell. ".repeat(4);
        let leaked: &'static str = Box::leak(supporting.into_boxed_str());
        let asked = claim(
            "It handled 40% more writes per second than the mutex version, [a](https://a.example/x) and [b](https://b.example/y).",
        );
        let table = pages(&[
            ("https://a.example/x", Err("login")),
            ("https://b.example/y", Ok(leaked)),
        ]);
        let verdict = verify_claim(&asked, &table, NO_MODEL).await;
        assert_eq!(verdict.finding.verdict(), Verdict::Supported);
        assert_eq!(verdict.source.as_deref(), Some("https://b.example/y"));
    }

    #[test]
    fn the_verifiers_reply_is_read_through_prose_and_a_fence() {
        let (verdict, quote) = parse_verifier_answer(
            "Sure:\n```json\n{\"verdict\": \"contradicted\", \"quote\": \"says 12\"}\n```",
        )
        .expect("parsed");
        assert_eq!(
            (verdict, quote.as_deref()),
            (Verdict::Contradicted, Some("says 12"))
        );
        assert!(parse_verifier_answer("no json here").is_none());
        assert!(parse_verifier_answer("{\"verdict\": \"maybe\"}").is_none());
    }
}
