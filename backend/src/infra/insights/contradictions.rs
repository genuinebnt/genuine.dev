//! Two published posts that state the same thing with different figures (docs/AGENT-PLAN.md §38, "contradiction"
//! detector, on the claim index of §34 W5).
//!
//! This is a rule, not a judgment: two measured-figure claims have the same words once their figures are taken out,
//! and share none of those figures. It cannot know which post is right, or whether the world changed between them,
//! so the card says "give different figures" and offers a drafted question rather than a fix.

use std::collections::{BTreeMap, BTreeSet};

use agent_insights::{Ask, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::OffsetDateTime;

use super::pack::{InsightInput, open_post};
use crate::error::AppError;

/// One measured-figure claim of a published post, as the claim index holds it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PostClaim {
    pub slug: String,
    pub title: String,
    pub published_at: Option<OffsetDateTime>,
    pub sentence: String,
    pub figures: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct ClaimFacts {
    pub claims: Vec<PostClaim>,
}

/// Words a claim needs once its figures are gone before two of them can be called the same statement.
const MIN_STEM_WORDS: usize = 6;
const SHOWN: usize = 3;

/// The claim's letters only: its words, lower-cased, with every figure and punctuation mark dropped, so "p99 latency is
/// 12 ms" and "p99 latency is 40 ms" have one stem.
fn stem(sentence: &str) -> Option<String> {
    let words: Vec<String> = sentence
        .split(|ch: char| !ch.is_alphabetic())
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect();
    (words.len() >= MIN_STEM_WORDS).then(|| words.join(" "))
}

fn figure_set(claim: &PostClaim) -> BTreeSet<String> {
    claim
        .figures
        .iter()
        .map(|figure| figure.trim().to_lowercase())
        .filter(|figure| !figure.is_empty())
        .collect()
}

/// A sentence as it is quoted in a card: the curly quotes are the card's own markup for a title.
fn plain(sentence: &str) -> String {
    sentence.replace(['“', '”'], "\"")
}

/// A later post that restates, with other figures, something an earlier post says.
struct Clash<'a> {
    later: &'a PostClaim,
    earlier: &'a PostClaim,
}

fn is_later(a: &PostClaim, b: &PostClaim) -> bool {
    (a.published_at, &a.slug) > (b.published_at, &b.slug)
}

fn clashes(facts: &ClaimFacts) -> BTreeMap<&str, Vec<Clash<'_>>> {
    let mut by_stem: BTreeMap<String, Vec<&PostClaim>> = BTreeMap::new();
    for claim in &facts.claims {
        if let Some(stem) = stem(&claim.sentence) {
            by_stem.entry(stem).or_default().push(claim);
        }
    }
    let mut found: BTreeMap<&str, Vec<Clash<'_>>> = BTreeMap::new();
    for group in by_stem.values() {
        for (index, first) in group.iter().enumerate() {
            for second in &group[index + 1..] {
                let (first_figures, second_figures) = (figure_set(first), figure_set(second));
                let different = first.slug != second.slug
                    && !first_figures.is_empty()
                    && !second_figures.is_empty()
                    && first_figures.is_disjoint(&second_figures);
                if different {
                    let (later, earlier) = if is_later(first, second) {
                        (*first, *second)
                    } else {
                        (*second, *first)
                    };
                    found
                        .entry(later.slug.as_str())
                        .or_default()
                        .push(Clash { later, earlier });
                }
            }
        }
    }
    found
}

/// Two published posts give different figures for the same statement.
pub struct ContradictingClaims;

impl Detector<InsightInput> for ContradictingClaims {
    fn id(&self) -> &'static str {
        "contradicting_claims"
    }

    fn describes(&self) -> &'static str {
        "A published post states a measured figure in the same words as an older post, with different figures."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let found = clashes(&input.claims);
        let mut findings: Vec<(usize, Finding)> = found
            .into_values()
            .filter_map(|list| {
                let count = list.len();
                let first = list.into_iter().next()?;
                let this = plain(&first.later.sentence);
                let other = plain(&first.earlier.sentence);
                Some((
                    count,
                    Finding {
                        detector: self.id().to_owned(),
                        subject: Subject::new("post", &first.later.slug),
                        severity: Severity::Warn,
                        facts: vec![
                            Fact::new("title", first.later.title.clone(), "documents.title"),
                            Fact::new("other post", first.earlier.title.clone(), "documents.title"),
                            Fact::new("this post says", this.clone(), "document_claims.claim_text"),
                            Fact::new("the other says", other.clone(), "document_claims.claim_text"),
                            Fact::new(
                                "statements that differ",
                                count as u64,
                                "claims with the same words and no shared figure",
                            ),
                        ],
                        headline: format!(
                            "“{}” and “{}” give different figures",
                            first.later.title, first.earlier.title
                        ),
                        body: format!("Here: {this} There: {other}"),
                        action: Some(open_post(&first.later.slug)),
                        ask: Some(Ask {
                            label: "Check which is right".to_owned(),
                            prompt: format!(
                                "“{}” says: {this} “{}” says: {other} Find out which figure is current, quote the evidence, and propose the edit to whichever post is wrong, as a proposal I can accept.",
                                first.later.title, first.earlier.title
                            ),
                        }),
                        surfaces: vec!["articles".to_owned(), "editor".to_owned()],
                        value: 0.7,
                        // A rule over wording, not a proof: the world may have changed between the two posts.
                        confidence: 0.5,
                        valid_until: None,
                    },
                ))
            })
            .collect();
        findings.sort_by(|a, b| {
            b.0.cmp(&a.0)
                .then_with(|| a.1.subject.id.cmp(&b.1.subject.id))
        });
        findings
            .into_iter()
            .take(SHOWN)
            .map(|(_, finding)| finding)
            .collect()
    }
}

pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![Box::new(ContradictingClaims)]
}

#[derive(sqlx::FromRow)]
struct ClaimRow {
    slug: String,
    title: String,
    published_at: Option<OffsetDateTime>,
    claim_text: String,
    figures: Vec<String>,
}

/// Reads the measured-figure claims of every published post from the claim index.
pub async fn gather(pool: &PgPool) -> Result<ClaimFacts, AppError> {
    let rows: Vec<ClaimRow> = sqlx::query_as(
        "select d.slug, d.title, d.published_at, c.claim_text, c.figures \
         from document_claims c join documents d on d.id = c.document_id \
         where d.status = 'published' and d.kind = 'post' and c.kind = 'number' \
           and cardinality(c.figures) > 0 \
         order by d.published_at desc nulls last, d.slug, c.claim_id limit 5000",
    )
    .fetch_all(pool)
    .await?;
    Ok(ClaimFacts {
        claims: rows
            .into_iter()
            .map(|row| PostClaim {
                slug: row.slug,
                title: row.title,
                published_at: row.published_at,
                sentence: row.claim_text,
                figures: row.figures,
            })
            .collect(),
    })
}

#[cfg(test)]
mod tests {
    use agent_insights::verify;
    use time::macros::datetime;

    use super::*;

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn claim(slug: &str, day: i64, sentence: &str, figures: &[&str]) -> PostClaim {
        PostClaim {
            slug: slug.to_owned(),
            title: slug.to_uppercase(),
            published_at: Some(NOW - time::Duration::days(day)),
            sentence: sentence.to_owned(),
            figures: figures.iter().map(|figure| (*figure).to_owned()).collect(),
        }
    }

    fn input(claims: Vec<PostClaim>) -> InsightInput {
        InsightInput {
            claims: ClaimFacts { claims },
            ..InsightInput::default()
        }
    }

    #[test]
    fn the_newer_post_gets_the_card_when_the_same_words_carry_different_figures() {
        let data = input(vec![
            claim(
                "old",
                90,
                "The p99 latency of the cache is 12 ms under load.",
                &["12 ms"],
            ),
            claim(
                "new",
                5,
                "The p99 latency of the cache is 40 ms under load.",
                &["40 ms"],
            ),
        ]);
        let found = ContradictingClaims.detect(&data, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.id, "new");
        assert!(found[0].headline.contains("NEW") && found[0].headline.contains("OLD"));
    }

    #[test]
    fn a_shared_figure_short_sentences_and_one_post_repeating_itself_are_not_contradictions() {
        let same_figure = input(vec![
            claim(
                "a",
                9,
                "The p99 latency of the cache is 12 ms under load.",
                &["12 ms"],
            ),
            claim(
                "b",
                3,
                "The p99 latency of the cache is 12 ms under load.",
                &["12 ms"],
            ),
        ]);
        assert!(ContradictingClaims.detect(&same_figure, NOW).is_empty());
        let short = input(vec![
            claim("a", 9, "It takes 12 ms.", &["12 ms"]),
            claim("b", 3, "It takes 40 ms.", &["40 ms"]),
        ]);
        assert!(ContradictingClaims.detect(&short, NOW).is_empty());
        let one_post = input(vec![
            claim(
                "a",
                9,
                "The p99 latency of the cache is 12 ms under load.",
                &["12 ms"],
            ),
            claim(
                "a",
                9,
                "The p99 latency of the cache is 40 ms under load.",
                &["40 ms"],
            ),
        ]);
        assert!(ContradictingClaims.detect(&one_post, NOW).is_empty());
    }

    #[test]
    fn the_wording_uses_only_numbers_and_names_the_facts_contain() {
        let data = input(vec![
            claim(
                "old",
                90,
                "The p99 latency of the “cache” is 12 ms under load.",
                &["12 ms"],
            ),
            claim(
                "new",
                5,
                "The p99 latency of the “cache” is 40 ms under load.",
                &["40 ms"],
            ),
        ]);
        for finding in ContradictingClaims.detect(&data, NOW) {
            for text in [&finding.headline, &finding.body] {
                assert!(verify(text, &finding.facts), "{text}");
            }
        }
    }
}
