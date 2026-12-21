//! The two jobs of the assistant's memory that need a model's judgement (docs/AGENT-PLAN.md §5, §54): proposing notes worth
//! keeping from what the owner said in past conversations, and finding notes that disagree with a newer one or that a
//! pinned note already covers. Rules pick what to ask about; the model only answers, and what it answers counts only as far as
//! the words it quotes are really there. Nothing is kept or removed here: a proposal waits for Approve or Reject, and a finding
//! is shown for the owner to act on (an accepted removal is an ordinary move to the Trash).

use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::memory::{self, Memory};
use crate::app::ports::{AiMessage, AiRequest, Role, TextModel};
use crate::error::AppError;

/// Conversation turns one suggestion run reads, newest of the unread ones.
const MAX_TURNS: i64 = 30;
/// What is read of one turn: a pasted draft would crowd out what the owner said about how they work.
const TURN_CHARS: usize = 1_000;
/// Notes proposed at once: the owner reviews each, so a long list is a chore.
const MAX_PROPOSALS: usize = 3;
/// A quote shorter than this proves nothing about where a note came from.
const MIN_QUOTE_CHARS: usize = 8;
const PROPOSE_MAX_TOKENS: u32 = 500;
const JUDGE_MAX_TOKENS: u32 = 300;

/// How alike (cosine) two notes of one scope must be before the judge is asked about them: alike enough to be about the same
/// thing. The ceiling is the duplicate threshold of `memory_cleanup`, above which the pair is a duplicate, not a conflict.
/// Neither is measured against the owner's real notes yet.
const MIN_SIMILARITY: f64 = 0.55;
const MAX_SIMILARITY: f64 = 0.92;
/// Pairs one check sends to the judge: each is a model call.
const MAX_PAIRS: i64 = 12;

/// `site_settings` key holding when the last suggestion run stopped reading, so a turn is never read twice.
const READ_UNTIL_KEY: &str = "agent_memory_suggested_until";

/// One thing the owner typed to the assistant.
#[derive(Debug, Clone)]
pub struct Said {
    pub run_id: Uuid,
    pub text: String,
}

/// A note the assistant would like to keep, with the owner's own words it comes from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Proposal {
    pub body: String,
    pub quote: String,
    /// The run whose message holds the quote.
    pub source_run: Uuid,
}

/// Lower case, one space between words: how two texts are compared when asking "are these words in there".
fn plain(text: &str) -> String {
    text.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// Whether `quote` is, word for word and ignoring case and spacing, in `text`.
fn quotes(text: &str, quote: &str) -> bool {
    let quote = plain(quote);
    quote.chars().count() >= MIN_QUOTE_CHARS && plain(text).contains(&quote)
}

const PROPOSE_SYSTEM: &str = "You read messages a blog owner typed to their writing assistant. Pick at most three LASTING \
    preferences or facts about how they want things done that the assistant should remember for every later conversation, for \
    example a style rule, a naming habit or something they never want. Skip what is about one post only, one-off requests, \
    questions and anything the owner did not say. Answer with ONLY a JSON object: \
    {\"notes\": [{\"note\": the memory in one short sentence of at most 200 characters, \"quote\": words copied EXACTLY from ONE \
    message that show it}]}. Never invent a quote. Answer {\"notes\": []} when nothing qualifies.";

/// What the model proposed, kept only where the quote is really in one of `said` and the note is a valid memory.
fn parse_proposals(answer: &str, said: &[Said]) -> Vec<Proposal> {
    #[derive(Deserialize)]
    struct Note {
        note: String,
        quote: String,
    }
    #[derive(Deserialize)]
    struct Answer {
        notes: Vec<Note>,
    }
    let Some(json) = answer
        .find('{')
        .zip(answer.rfind('}'))
        .and_then(|(start, end)| answer.get(start..=end))
    else {
        return Vec::new();
    };
    let Ok(parsed) = serde_json::from_str::<Answer>(json) else {
        return Vec::new();
    };
    let mut proposals: Vec<Proposal> = Vec::new();
    for note in parsed.notes {
        let Ok(body) = memory::clean(&note.note) else {
            continue;
        };
        let Some(source) = said.iter().find(|s| quotes(&s.text, &note.quote)) else {
            continue;
        };
        if proposals.iter().any(|p| p.body.eq_ignore_ascii_case(&body)) {
            continue;
        }
        proposals.push(Proposal {
            body,
            quote: note.quote.trim().to_owned(),
            source_run: source.run_id,
        });
        if proposals.len() == MAX_PROPOSALS {
            break;
        }
    }
    proposals
}

/// Asks the model what is worth remembering from `said`. `None` when it could not be asked; an empty list when nothing is.
pub async fn propose<M: TextModel>(model: &M, said: &[Said]) -> Option<Vec<Proposal>> {
    let messages: String = said
        .iter()
        .enumerate()
        .map(|(place, s)| format!("Message {}: {}\n\n", place + 1, s.text))
        .collect();
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: PROPOSE_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: messages,
                },
            ],
            max_tokens: PROPOSE_MAX_TOKENS,
        })
        .await
        .map_err(|error| tracing::warn!(%error, "the memory proposals could not be asked for"))
        .ok()?;
    Some(parse_proposals(&answer.text, said))
}

/// What a suggestion run did.
#[derive(Debug, Serialize)]
pub struct Suggested {
    /// How many unread messages were looked at; 0 when there were none and no model was asked.
    pub read: usize,
    /// The notes now waiting under Proposed.
    pub proposed: Vec<Memory>,
}

/// Reads what the owner said since the last run, asks the model for lasting preferences in it, and adds each as a proposed
/// memory. A text already kept in any state (approved, rejected or trashed) is not proposed again, so a rejected note stays
/// rejected. The reading position moves on only when the model answered, so a failed call loses nothing.
pub async fn suggest<M: TextModel>(
    pool: &PgPool,
    model: &M,
) -> Result<Option<Suggested>, AppError> {
    let since: Option<OffsetDateTime> = sqlx::query_scalar(
        "select (value #>> '{}')::timestamptz from site_settings where key = $1",
    )
    .bind(READ_UNTIL_KEY)
    .fetch_optional(pool)
    .await?
    .flatten();
    let mut turns: Vec<(Uuid, String, OffsetDateTime)> = sqlx::query_as(
        "select run_id, prompt, created_at from agent_thread_turns
         where status = 'finished' and ($1::timestamptz is null or created_at > $1)
         order by created_at desc limit $2",
    )
    .bind(since)
    .bind(MAX_TURNS)
    .fetch_all(pool)
    .await?;
    turns.reverse();
    let Some(newest) = turns.last().map(|(_, _, at)| *at) else {
        return Ok(Some(Suggested {
            read: 0,
            proposed: Vec::new(),
        }));
    };
    let said: Vec<Said> = turns
        .iter()
        .map(|(run_id, prompt, _)| Said {
            run_id: *run_id,
            text: prompt.chars().take(TURN_CHARS).collect(),
        })
        .collect();

    let Some(proposals) = propose(model, &said).await else {
        return Ok(None);
    };
    let mut proposed = Vec::new();
    for proposal in proposals {
        let known: bool = sqlx::query_scalar(
            "select exists (select 1 from agent_memories where lower(body) = lower($1))",
        )
        .bind(&proposal.body)
        .fetch_one(pool)
        .await?;
        if known {
            continue;
        }
        let id = Uuid::now_v7();
        sqlx::query(
            "insert into agent_memories (id, body, state, source_run) values ($1, $2, 'proposed', $3)",
        )
        .bind(id)
        .bind(&proposal.body)
        .bind(proposal.source_run)
        .execute(pool)
        .await?;
        if let Some(memory) = memory::get(pool, id).await? {
            proposed.push(memory);
        }
    }
    sqlx::query(
        "insert into site_settings (key, value) values ($1, to_jsonb($2::timestamptz::text))
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(READ_UNTIL_KEY)
    .bind(newest)
    .execute(pool)
    .await?;
    Ok(Some(Suggested {
        read: said.len(),
        proposed,
    }))
}

/// Two notes of one scope that are about the same thing without being duplicates. `older` and `newer` are by creation time.
#[derive(Debug, Clone)]
pub struct Pair {
    pub older: Memory,
    pub newer: Memory,
}

/// The alike-but-not-duplicate pairs among the approved, un-trashed notes, the most alike first. Only notes of one scope that
/// were embedded by one model are compared, so a note about one post is never set against another's.
pub async fn candidates(pool: &PgPool) -> Result<Vec<Pair>, AppError> {
    let ids: Vec<(Uuid, Uuid)> = sqlx::query_as(
        "select a.id, b.id
         from agent_memories a
         join agent_memories b on a.id < b.id
           and a.scope = b.scope and a.scope_ref is not distinct from b.scope_ref
           and a.embedding_model = b.embedding_model
         where a.state = 'approved' and a.trashed_at is null
           and b.state = 'approved' and b.trashed_at is null
           and a.embedding is not null and b.embedding is not null
           and 1 - (a.embedding <=> b.embedding) >= $1
           and 1 - (a.embedding <=> b.embedding) < $2
         order by a.embedding <=> b.embedding
         limit $3",
    )
    .bind(MIN_SIMILARITY)
    .bind(MAX_SIMILARITY)
    .bind(MAX_PAIRS)
    .fetch_all(pool)
    .await?;
    let mut pairs = Vec::with_capacity(ids.len());
    for (first, second) in ids {
        let (Some(first), Some(second)) = (
            memory::get(pool, first).await?,
            memory::get(pool, second).await?,
        ) else {
            continue;
        };
        let (older, newer) = if first.created_at <= second.created_at {
            (first, second)
        } else {
            (second, first)
        };
        pairs.push(Pair { older, newer });
    }
    Ok(pairs)
}

/// What the judge said about two notes, A (the older) and B (the newer).
#[derive(Debug, PartialEq, Eq)]
enum Relation {
    /// They cannot both be true.
    Contradicts {
        older_quote: String,
        newer_quote: String,
    },
    /// The pinned B already says everything the unpinned A says; the quote is B's words.
    Covered {
        by_quote: String,
    },
    Unrelated,
}

const JUDGE_SYSTEM: &str = "You compare TWO notes an assistant keeps about its owner's preferences. A is older, B is newer. \
    You see nothing else. Answer with ONLY a JSON object: {\"verdict\": \"contradicts\" | \"a_covered_by_b\" | \"unrelated\", \
    \"a_quote\": words copied EXACTLY from A, \"b_quote\": words copied EXACTLY from B}. \"contradicts\" means the owner cannot \
    want both (they ask for opposite things about the same matter; a different matter or a narrower case is not a \
    contradiction) and needs both quotes. \"a_covered_by_b\" means everything A asks for is already asked for by B and needs \
    b_quote. Otherwise \"unrelated\". Never invent a quote; when unsure answer unrelated.";

async fn judge<M: TextModel>(model: &M, pair: &Pair) -> Option<Relation> {
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: JUDGE_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: format!("A: {}\n\nB: {}\n", pair.older.body, pair.newer.body),
                },
            ],
            max_tokens: JUDGE_MAX_TOKENS,
        })
        .await
        .map_err(|error| tracing::warn!(%error, "the memory judge could not be asked"))
        .ok()?;
    parse_relation(&answer.text, &pair.older.body, &pair.newer.body)
}

/// The judge's answer, or `None` when it was not understood or a quote is not in the note it is said to come from.
fn parse_relation(answer: &str, older: &str, newer: &str) -> Option<Relation> {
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
        "unrelated" | "consistent" => Some(Relation::Unrelated),
        "contradicts" => {
            let (older_quote, newer_quote) = (parsed.a_quote?, parsed.b_quote?);
            (quotes(older, &older_quote) && quotes(newer, &newer_quote)).then_some(
                Relation::Contradicts {
                    older_quote,
                    newer_quote,
                },
            )
        }
        "a_covered_by_b" => {
            let by_quote = parsed.b_quote?;
            quotes(newer, &by_quote).then_some(Relation::Covered { by_quote })
        }
        _ => None,
    }
}

/// An older note and a newer one that ask for opposite things. The owner chooses which stands.
#[derive(Debug, Serialize)]
pub struct Contradiction {
    pub older: Memory,
    pub newer: Memory,
    pub older_quote: String,
    pub newer_quote: String,
}

/// An unpinned note that a pinned one already says. There is no separate style sheet to be covered by yet (the plan's 2 KB
/// sheet is not built), so the pinned notes, which are always shown, stand in for it.
#[derive(Debug, Serialize)]
pub struct Superseded {
    pub memory: Memory,
    pub by: Memory,
    pub quote: String,
}

/// What a check found.
#[derive(Debug, Default, Serialize)]
pub struct Conflicts {
    pub contradictions: Vec<Contradiction>,
    pub superseded: Vec<Superseded>,
    /// Pairs the judge was asked about.
    pub weighed: usize,
    /// Whether a model was asked; without one nothing is claimed, and `weighed` is 0.
    pub judged: bool,
}

/// Asks the judge about each of `pairs`. A contradiction is reported whatever the pinning; a covered note only when it is not
/// pinned and the note covering it is, since an unpinned note covering a pinned one would have the owner drop the stronger.
pub async fn judge_pairs<M: TextModel>(model: &M, pairs: Vec<Pair>) -> Conflicts {
    let mut found = Conflicts {
        weighed: pairs.len(),
        judged: true,
        ..Conflicts::default()
    };
    for pair in pairs {
        match judge(model, &pair).await {
            Some(Relation::Contradicts {
                older_quote,
                newer_quote,
            }) => found.contradictions.push(Contradiction {
                older: pair.older,
                newer: pair.newer,
                older_quote,
                newer_quote,
            }),
            Some(Relation::Covered { by_quote }) if !pair.older.always && pair.newer.always => {
                found.superseded.push(Superseded {
                    memory: pair.older,
                    by: pair.newer,
                    quote: by_quote,
                });
            }
            _ => {}
        }
    }
    found
}

/// The check the Clean up panel runs on request: candidate pairs by meaning, each judged by the model.
pub async fn conflicts<M: TextModel>(pool: &PgPool, model: &M) -> Result<Conflicts, AppError> {
    Ok(judge_pairs(model, candidates(pool).await?).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::ports::{AiUsage, ModelAnswer};
    use std::sync::Mutex;

    /// Answers each call with the next scripted text, and remembers what it was asked.
    struct Scripted(Mutex<Vec<&'static str>>, Mutex<Vec<String>>);

    fn scripted(answers: &[&'static str]) -> Scripted {
        let mut answers = answers.to_vec();
        answers.reverse();
        Scripted(Mutex::new(answers), Mutex::new(Vec::new()))
    }

    impl TextModel for Scripted {
        async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError> {
            self.1
                .lock()
                .expect("asked")
                .push(request.messages[1].content.clone());
            let text = self.0.lock().expect("script").pop().unwrap_or("{}");
            Ok(ModelAnswer {
                text: text.to_owned(),
                usage: AiUsage {
                    input_tokens: 0,
                    output_tokens: 0,
                    cost_usd: None,
                },
            })
        }
    }

    fn said(text: &str) -> Said {
        Said {
            run_id: Uuid::now_v7(),
            text: text.to_owned(),
        }
    }

    fn note(body: &str, always: bool, age_days: i64) -> Memory {
        Memory {
            id: Uuid::now_v7(),
            body: body.to_owned(),
            scope: "global".to_owned(),
            scope_ref: None,
            state: "approved".to_owned(),
            always,
            uses: 0,
            last_used_at: None,
            trashed_at: None,
            created_at: OffsetDateTime::now_utc() - time::Duration::days(age_days),
        }
    }

    fn pair(older: &str, older_pinned: bool, newer: &str, newer_pinned: bool) -> Pair {
        Pair {
            older: note(older, older_pinned, 10),
            newer: note(newer, newer_pinned, 1),
        }
    }

    #[test]
    fn a_proposal_names_the_message_its_quote_is_in() {
        let messages = [
            said("Please tighten the intro."),
            said("I never use semicolons in my posts, keep that in mind."),
        ];
        let answer = r#"{"notes":[{"note":"Never use semicolons in posts.","quote":"I NEVER use  semicolons"}]}"#;

        let proposals = parse_proposals(answer, &messages);

        assert_eq!(proposals.len(), 1);
        assert_eq!(proposals[0].body, "Never use semicolons in posts.");
        assert_eq!(proposals[0].source_run, messages[1].run_id);
    }

    #[test]
    fn a_proposal_with_an_invented_or_tiny_quote_is_dropped() {
        let messages = [said("I never use semicolons in my posts.")];
        let answer = r#"{"notes":[
            {"note":"Prefers tabs.","quote":"I always indent with tabs"},
            {"note":"Short.","quote":"never"},
            {"note":"Never use semicolons.","quote":"never use semicolons"}]}"#;

        let proposals = parse_proposals(answer, &messages);

        assert_eq!(
            proposals
                .iter()
                .map(|p| p.body.as_str())
                .collect::<Vec<_>>(),
            ["Never use semicolons."]
        );
    }

    #[test]
    fn a_proposal_is_capped_deduplicated_and_must_be_a_valid_memory() {
        let messages = [said("alpha beta gamma delta epsilon zeta eta theta")];
        let long = "x".repeat(600);
        let answer = format!(
            r#"{{"notes":[
            {{"note":"One","quote":"alpha beta gamma"}},
            {{"note":"one","quote":"beta gamma delta"}},
            {{"note":"{long}","quote":"gamma delta epsilon"}},
            {{"note":"Two","quote":"delta epsilon zeta"}},
            {{"note":"Three","quote":"epsilon zeta eta"}},
            {{"note":"Four","quote":"zeta eta theta"}}]}}"#
        );

        let bodies: Vec<String> = parse_proposals(&answer, &messages)
            .into_iter()
            .map(|p| p.body)
            .collect();

        assert_eq!(bodies, ["One", "Two", "Three"]);
    }

    #[test]
    fn an_answer_that_is_not_json_proposes_nothing() {
        assert!(
            parse_proposals("Sure! Here you go.", &[said("whatever the owner said")]).is_empty()
        );
    }

    #[tokio::test]
    async fn the_model_is_shown_the_owners_messages_and_its_answer_is_guarded() {
        let model = scripted(&[
            r#"{"notes":[{"note":"Posts open with the result.","quote":"open with the result"}]}"#,
        ]);
        let messages = [said("Always open with the result, then the method.")];

        let proposals = propose(&model, &messages).await.expect("answered");

        assert_eq!(proposals.len(), 1);
        assert!(model.1.lock().expect("asked")[0].contains("Message 1: Always open with"));
    }

    #[test]
    fn a_contradiction_counts_only_with_both_quotes_in_the_notes() {
        let (older, newer) = ("Keep posts under 800 words", "Posts may run to 3000 words");

        let real = parse_relation(
            r#"{"verdict":"contradicts","a_quote":"under 800 words","b_quote":"run to 3000 words"}"#,
            older,
            newer,
        );
        let invented = parse_relation(
            r#"{"verdict":"contradicts","a_quote":"under 800 words","b_quote":"as long as you like"}"#,
            older,
            newer,
        );
        let missing = parse_relation(
            r#"{"verdict":"contradicts","a_quote":"under 800 words"}"#,
            older,
            newer,
        );

        assert!(matches!(real, Some(Relation::Contradicts { .. })));
        assert_eq!(invented, None);
        assert_eq!(missing, None);
    }

    #[tokio::test]
    async fn a_contradiction_is_reported_with_the_older_and_the_newer_note() {
        let model = scripted(&[
            r#"{"verdict":"contradicts","a_quote":"under 800 words","b_quote":"run to 3000 words"}"#,
        ]);
        let pairs = vec![pair(
            "Keep posts under 800 words",
            false,
            "Posts may run to 3000 words",
            false,
        )];

        let found = judge_pairs(&model, pairs).await;

        assert!(found.judged);
        assert_eq!(found.weighed, 1);
        assert_eq!(found.contradictions.len(), 1);
        assert_eq!(
            found.contradictions[0].older.body,
            "Keep posts under 800 words"
        );
        assert!(found.superseded.is_empty());
    }

    #[tokio::test]
    async fn only_an_unpinned_note_covered_by_a_pinned_one_is_superseded() {
        let covered = r#"{"verdict":"a_covered_by_b","b_quote":"lowercase tags"}"#;
        let model = scripted(&[covered, covered, covered]);
        let pairs = vec![
            pair(
                "Tags in lower case",
                false,
                "Always use lowercase tags",
                true,
            ),
            pair(
                "Tags in lower case",
                true,
                "Always use lowercase tags",
                false,
            ),
            pair(
                "Tags in lower case",
                false,
                "Always use lowercase tags",
                false,
            ),
        ];

        let found = judge_pairs(&model, pairs).await;

        assert_eq!(found.superseded.len(), 1);
        assert_eq!(found.superseded[0].by.body, "Always use lowercase tags");
        assert!(found.superseded[0].by.always);
        assert!(found.contradictions.is_empty());
    }

    #[tokio::test]
    async fn a_judge_that_fails_or_rambles_claims_nothing() {
        let model = scripted(&["I think they conflict", r#"{"verdict":"unrelated"}"#]);
        let pairs = vec![
            pair("Short intros", false, "Long intros", false),
            pair("Short intros", false, "Dark mode", false),
        ];

        let found = judge_pairs(&model, pairs).await;

        assert_eq!(found.weighed, 2);
        assert!(found.contradictions.is_empty() && found.superseded.is_empty());
    }
}
