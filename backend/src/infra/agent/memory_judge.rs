//! The jobs of the assistant's memory that need a model's judgement (docs/AGENT-PLAN.md §5, §48, §54): proposing notes worth
//! keeping from what the owner said in past conversations or wrote in their posts, and finding notes that disagree with a newer one or that a
//! pinned note already covers. Rules pick what to ask about; the model only answers, and what it answers counts only as far as
//! the words it quotes are really there. Nothing is kept or removed here: a proposal waits for Approve or Reject, and a finding
//! is shown for the owner to act on (an accepted removal is an ordinary move to the Trash).

use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::memory::{self, Memory};
use super::memory_verdicts::{self, Fresh, Known};
use super::style_sheet;
use crate::app::ports::{AiMessage, AiRequest, Role, TextModel};
use crate::error::AppError;

/// Conversation turns one suggestion run reads, newest of the unread ones.
const MAX_TURNS: i64 = 30;
/// What is read of one turn: a pasted draft would crowd out what the owner said about how they work.
const TURN_CHARS: usize = 1_000;
/// Posts a seeding run reads, and how much of each: enough to see habits, not to bill for a whole archive.
const SEED_POSTS: i64 = 12;
const POST_CHARS: usize = 2_500;
/// The longest quote kept as a note's origin.
const ORIGIN_QUOTE_CHARS: usize = 160;
/// A quote shorter than this proves nothing about where a note came from.
const MIN_QUOTE_CHARS: usize = 8;
const PROPOSE_MAX_TOKENS: u32 = 700;
const JUDGE_MAX_TOKENS: u32 = 300;

/// How alike (cosine) two notes of one scope must be before the judge is asked about them: alike enough to be about the same
/// thing. The ceiling is the duplicate threshold of `memory_cleanup`, above which the pair is a duplicate, not a conflict.
/// Neither is measured against the owner's real notes yet.
const MIN_SIMILARITY: f64 = 0.55;
const MAX_SIMILARITY: f64 = 0.92;
/// Pairs one check sends to the judge: each is a model call. Pairs judged before cost nothing and do not count.
const MAX_PAIRS: usize = 12;
/// Alike pairs one check looks at, judged before or not.
const MAX_CANDIDATES: i64 = 200;
/// Notes held against the style sheet in one call, the newest first.
const MAX_SHEET_NOTES: i64 = 60;
const SHEET_MAX_TOKENS: u32 = 900;
/// How many notes a proposal is held against; the oldest are past the point of being asked again.
const NOTES_SHOWN: i64 = 80;

/// `site_settings` key holding when the last suggestion run stopped reading, so a turn is never read twice.
const READ_UNTIL_KEY: &str = "agent_memory_suggested_until";
/// The same for seeding from posts: the newest `published_at` already read.
const SEEDED_UNTIL_KEY: &str = "agent_memory_seeded_until";

/// Where proposals are drawn from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reading {
    /// What the owner typed to the assistant.
    Chats,
    /// What the owner published.
    Posts,
}

impl Reading {
    /// Notes proposed at once: the owner reviews each, so a long list is a chore.
    fn limit(self) -> usize {
        match self {
            Self::Chats => 3,
            Self::Posts => 8,
        }
    }

    fn heading(self) -> &'static str {
        match self {
            Self::Chats => "Message",
            Self::Posts => "Post",
        }
    }

    fn system(self) -> String {
        match self {
            Self::Chats => format!(
                "You read messages a blog owner typed to their writing assistant. Pick at most {} LASTING preferences or facts \
                about how they want things done that the assistant should remember for every later conversation, for example a \
                style rule, a naming habit or something they never want. Skip what is about one post only, one-off requests, \
                questions and anything the owner did not say. {ANSWER}",
                self.limit()
            ),
            Self::Posts => format!(
                "You read posts a blog owner published. Pick at most {} habits of THEIR writing that an assistant helping them \
                should keep to: preferred terms or spellings, things they never write, a recurring structure or way of opening or \
                closing. Only what shows in more than one place or is clearly deliberate; nothing about one post's subject. {ANSWER}",
                self.limit()
            ),
        }
    }

    /// What the Memory page shows under a note so the owner can see where it came from.
    fn origin(self, quote: &str, label: &str) -> String {
        let quote: String = quote.chars().take(ORIGIN_QUOTE_CHARS).collect();
        match self {
            Self::Chats => format!("You said: “{quote}”"),
            Self::Posts => format!("“{quote}” in {label}"),
        }
    }
}

const ANSWER: &str = "Answer with ONLY a JSON object: {\"notes\": [{\"note\": the memory in one short sentence of at most 200 \
    characters, \"quote\": words copied EXACTLY from ONE message or post that show it}]}. Never invent a quote. Answer \
    {\"notes\": []} when nothing qualifies.";

/// One thing the owner typed or published.
#[derive(Debug, Clone)]
pub struct Source {
    /// The run of a chat message; none for a post.
    pub run_id: Option<Uuid>,
    /// A post's title; empty for a message.
    pub label: String,
    pub text: String,
}

/// A note the assistant would like to keep, with the owner's own words it comes from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Proposal {
    pub body: String,
    pub quote: String,
    /// The run whose message holds the quote.
    pub source_run: Option<Uuid>,
    /// Where it came from, in words, for the Memory page.
    pub origin: String,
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

/// What the model proposed, kept only where the quote is really in one of `sources` and the note is a valid memory.
fn parse_proposals(answer: &str, reading: Reading, sources: &[Source]) -> Vec<Proposal> {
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
        let Some(source) = sources.iter().find(|s| quotes(&s.text, &note.quote)) else {
            continue;
        };
        if proposals.iter().any(|p| p.body.eq_ignore_ascii_case(&body)) {
            continue;
        }
        proposals.push(Proposal {
            origin: reading.origin(note.quote.trim(), &source.label),
            body,
            quote: note.quote.trim().to_owned(),
            source_run: source.run_id,
        });
        if proposals.len() == reading.limit() {
            break;
        }
    }
    proposals
}

/// Asks the model what is worth remembering from `sources`, shown the notes the owner already answered (`answered`) so that it
/// does not propose one again in other words. `None` when it could not be asked; an empty list when nothing is.
pub async fn propose<M: TextModel>(
    model: &M,
    reading: Reading,
    sources: &[Source],
    answered: &[String],
) -> Option<Vec<Proposal>> {
    let mut system = reading.system();
    if !answered.is_empty() {
        system.push_str(
            "\n\nThe owner has already kept or turned down these notes. Never propose one that says the same in other words:",
        );
        for note in answered {
            system.push_str("\n- ");
            system.push_str(note);
        }
    }
    let text: String = sources
        .iter()
        .enumerate()
        .map(|(place, s)| format!("{} {}: {}\n\n", reading.heading(), place + 1, s.text))
        .collect();
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: system,
                },
                AiMessage {
                    role: Role::User,
                    content: text,
                },
            ],
            max_tokens: PROPOSE_MAX_TOKENS,
        })
        .await
        .map_err(|error| tracing::warn!(%error, "the memory proposals could not be asked for"))
        .ok()?;
    Some(parse_proposals(&answer.text, reading, sources))
}

/// What a suggestion or seeding run did.
#[derive(Debug, Serialize)]
pub struct Suggested {
    /// How many unread messages or posts were looked at; 0 when there were none and no model was asked.
    pub read: usize,
    /// The notes now waiting under Proposed.
    pub proposed: Vec<Memory>,
}

async fn read_until(pool: &PgPool, key: &str) -> Result<Option<OffsetDateTime>, AppError> {
    Ok(
        sqlx::query_scalar(
            "select (value #>> '{}')::timestamptz from site_settings where key = $1",
        )
        .bind(key)
        .fetch_optional(pool)
        .await?
        .flatten(),
    )
}

async fn move_read_until(pool: &PgPool, key: &str, until: OffsetDateTime) -> Result<(), AppError> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, to_jsonb($2::timestamptz::text))
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(key)
    .bind(until)
    .execute(pool)
    .await?;
    Ok(())
}

/// The newest notes in any state, a rejected one included: what a proposal must not repeat.
async fn answered_notes(pool: &PgPool) -> Result<Vec<String>, AppError> {
    Ok(
        sqlx::query_scalar("select body from agent_memories order by created_at desc limit $1")
            .bind(NOTES_SHOWN)
            .fetch_all(pool)
            .await?,
    )
}

/// Adds each proposal as a proposed memory unless the same text is held in any state (approved, rejected or trashed), so a
/// rejected note stays rejected. Returns the rows added.
async fn add_proposed(pool: &PgPool, proposals: Vec<Proposal>) -> Result<Vec<Memory>, AppError> {
    let mut added = Vec::new();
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
            "insert into agent_memories (id, body, state, source_run, origin) values ($1, $2, 'proposed', $3, $4)",
        )
        .bind(id)
        .bind(&proposal.body)
        .bind(proposal.source_run)
        .bind(&proposal.origin)
        .execute(pool)
        .await?;
        if let Some(memory) = memory::get(pool, id).await? {
            added.push(memory);
        }
    }
    Ok(added)
}

/// Reads what the owner said since the last run, asks the model for lasting preferences in it, and adds each as a proposed
/// memory. The reading position moves on only when the model answered, so a failed call loses nothing.
pub async fn suggest<M: TextModel>(
    pool: &PgPool,
    model: &M,
) -> Result<Option<Suggested>, AppError> {
    let since = read_until(pool, READ_UNTIL_KEY).await?;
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
    let said: Vec<Source> = turns
        .iter()
        .map(|(run_id, prompt, _)| Source {
            run_id: Some(*run_id),
            label: String::new(),
            text: prompt.chars().take(TURN_CHARS).collect(),
        })
        .collect();

    let answered = answered_notes(pool).await?;
    let Some(proposals) = propose(model, Reading::Chats, &said, &answered).await else {
        return Ok(None);
    };
    let proposed = add_proposed(pool, proposals).await?;
    move_read_until(pool, READ_UNTIL_KEY, newest).await?;
    Ok(Some(Suggested {
        read: said.len(),
        proposed,
    }))
}

/// First-run seeding (plan §48): reads the owner's latest published posts that were not read before (sample content is
/// skipped) and proposes habits of their writing. Each waits for Approve like any other proposal.
pub async fn seed<M: TextModel>(pool: &PgPool, model: &M) -> Result<Option<Suggested>, AppError> {
    let since = read_until(pool, SEEDED_UNTIL_KEY).await?;
    let mut posts: Vec<(String, String, OffsetDateTime)> = sqlx::query_as(
        "select title, body_markdown, published_at from documents
         where kind = 'post' and status = 'published' and origin = 'owner' and published_at is not null
           and ($1::timestamptz is null or published_at > $1)
         order by published_at desc limit $2",
    )
    .bind(since)
    .bind(SEED_POSTS)
    .fetch_all(pool)
    .await?;
    posts.reverse();
    let Some(newest) = posts.last().map(|(_, _, at)| *at) else {
        return Ok(Some(Suggested {
            read: 0,
            proposed: Vec::new(),
        }));
    };
    let read: Vec<Source> = posts
        .into_iter()
        .map(|(title, body, _)| Source {
            run_id: None,
            text: body.chars().take(POST_CHARS).collect(),
            label: title,
        })
        .collect();

    let answered = answered_notes(pool).await?;
    let Some(proposals) = propose(model, Reading::Posts, &read, &answered).await else {
        return Ok(None);
    };
    let proposed = add_proposed(pool, proposals).await?;
    move_read_until(pool, SEEDED_UNTIL_KEY, newest).await?;
    Ok(Some(Suggested {
        read: read.len(),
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
    .bind(MAX_CANDIDATES)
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
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "relation", rename_all = "snake_case")]
pub enum Relation {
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

/// An unpinned note that a pinned one already says.
#[derive(Debug, Serialize)]
pub struct Superseded {
    pub memory: Memory,
    pub by: Memory,
    pub quote: String,
}

/// A note the style sheet already says, with the sheet's words that say it.
#[derive(Debug, Serialize)]
pub struct InStyleSheet {
    pub memory: Memory,
    pub quote: String,
}

/// What a check found.
#[derive(Debug, Default, Serialize)]
pub struct Conflicts {
    pub contradictions: Vec<Contradiction>,
    pub superseded: Vec<Superseded>,
    pub in_style_sheet: Vec<InStyleSheet>,
    /// Pairs the judge compared, now or in an earlier check of the same words.
    pub weighed: usize,
    /// Notes held against the style sheet, now or earlier; 0 when the sheet is empty.
    pub against_sheet: usize,
    /// Whether a model was asked; without one nothing is claimed, and `weighed` is 0.
    pub judged: bool,
}

fn pair_key(pair: &Pair) -> String {
    memory_verdicts::key("pair", &pair.older.body, &pair.newer.body)
}

/// Judges each of `pairs`: from `known` when the same words were compared before, else by asking the model, for at most
/// `MAX_PAIRS` of them. Returns what was found and the verdicts to keep. A contradiction is reported whatever the pinning; a
/// covered note only when it is not pinned and the note covering it is, since an unpinned note covering a pinned one would
/// have the owner drop the stronger.
pub async fn judge_pairs<M: TextModel>(
    model: &M,
    pairs: Vec<Pair>,
    known: &Known<Relation>,
) -> (Conflicts, Vec<Fresh<Relation>>) {
    let mut found = Conflicts {
        judged: true,
        ..Conflicts::default()
    };
    let mut fresh = Vec::new();
    let mut asked = 0;
    for pair in pairs {
        let key = pair_key(&pair);
        let relation = match known.get(&key) {
            Some(relation) => Some(relation.clone()),
            None if asked < MAX_PAIRS => {
                asked += 1;
                let relation = judge(model, &pair).await;
                if let Some(verdict) = relation.clone() {
                    fresh.push(Fresh {
                        key,
                        memory: pair.older.id,
                        other: Some(pair.newer.id),
                        verdict,
                    });
                }
                relation
            }
            None => continue,
        };
        found.weighed += 1;
        match relation {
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
    (found, fresh)
}

/// Whether the style sheet says a note already: the sheet's words that do, or none.
type SaidBySheet = Option<String>;

const SHEET_SYSTEM: &str = "You compare numbered NOTES an assistant keeps about its owner's preferences with the owner's STYLE \
    SHEET, which the assistant is always shown. Find the notes that add nothing: everything the note asks for is already asked \
    for by the sheet. A note that is narrower, broader or about another matter is NOT covered. Answer with ONLY a JSON object: \
    {\"covered\": [{\"note\": its number, \"quote\": words copied EXACTLY from the STYLE SHEET that say it}]}. Never invent a \
    quote; when unsure leave the note out. Answer {\"covered\": []} when none is.";

/// The sheet's answer per note, in the order of `notes`: only a quote that is really in the sheet counts. `None` when the
/// answer could not be read, so nothing is claimed or remembered about any of them.
fn parse_sheet(answer: &str, sheet: &str, notes: usize) -> Option<Vec<SaidBySheet>> {
    #[derive(Deserialize)]
    struct Covered {
        note: usize,
        quote: String,
    }
    #[derive(Deserialize)]
    struct Answer {
        covered: Vec<Covered>,
    }
    let start = answer.find('{')?;
    let end = answer.rfind('}')?;
    let parsed: Answer = serde_json::from_str(answer.get(start..=end)?).ok()?;
    let mut said = vec![None; notes];
    for covered in parsed.covered {
        let slot = covered.note.checked_sub(1).and_then(|at| said.get_mut(at));
        if let Some(slot) = slot
            && quotes(sheet, &covered.quote)
        {
            *slot = Some(covered.quote.trim().to_owned());
        }
    }
    Some(said)
}

/// Which of `notes` the `sheet` already says, in one call for all of them.
async fn judge_sheet<M: TextModel>(
    model: &M,
    sheet: &str,
    notes: &[&Memory],
) -> Option<Vec<SaidBySheet>> {
    let listed: String = notes
        .iter()
        .enumerate()
        .map(|(place, note)| format!("{}. {}\n", place + 1, note.body))
        .collect();
    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: SHEET_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: format!("STYLE SHEET:\n{sheet}\n\nNOTES:\n{listed}"),
                },
            ],
            max_tokens: SHEET_MAX_TOKENS,
        })
        .await
        .map_err(
            |error| tracing::warn!(%error, "the notes could not be held against the style sheet"),
        )
        .ok()?;
    parse_sheet(&answer.text, sheet, notes.len())
}

/// The unpinned notes about everything that the style sheet already says, and how many were held against it. A note about one
/// post or series is left alone: it is there because that one is different.
async fn covered_by_sheet<M: TextModel>(
    pool: &PgPool,
    model: &M,
) -> Result<(Vec<InStyleSheet>, usize), AppError> {
    let sheet = style_sheet::get(pool).await?;
    if sheet.trim().is_empty() {
        return Ok((Vec::new(), 0));
    }
    let notes: Vec<Memory> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "select {} from agent_memories
         where state = 'approved' and trashed_at is null and scope = 'global' and not always
         order by created_at desc limit $1",
        memory::COLUMNS
    )))
    .bind(MAX_SHEET_NOTES)
    .fetch_all(pool)
    .await?;
    let key = |note: &Memory| memory_verdicts::key("sheet", &note.body, &sheet);
    let keys: Vec<String> = notes.iter().map(key).collect();
    let mut verdicts: Known<SaidBySheet> = memory_verdicts::load(pool, &keys).await?;
    let unasked: Vec<&Memory> = notes
        .iter()
        .filter(|note| !verdicts.contains_key(&key(note)))
        .collect();
    if !unasked.is_empty()
        && let Some(said) = judge_sheet(model, &sheet, &unasked).await
    {
        let fresh: Vec<Fresh<SaidBySheet>> = unasked
            .iter()
            .zip(said)
            .map(|(note, verdict)| Fresh {
                key: key(note),
                memory: note.id,
                other: None,
                verdict,
            })
            .collect();
        memory_verdicts::store(pool, &fresh).await?;
        verdicts.extend(fresh.into_iter().map(|item| (item.key, item.verdict)));
    }
    let weighed = keys
        .iter()
        .filter(|key| verdicts.contains_key(*key))
        .count();
    let covered = notes
        .into_iter()
        .filter_map(|memory| {
            let quote = verdicts.get(&key(&memory)).cloned().flatten()?;
            Some(InStyleSheet { memory, quote })
        })
        .collect();
    Ok((covered, weighed))
}

/// The check the Clean up panel runs on request: candidate pairs by meaning and notes against the style sheet, each judged by
/// the model once for the same words.
pub async fn conflicts<M: TextModel>(pool: &PgPool, model: &M) -> Result<Conflicts, AppError> {
    let pairs = candidates(pool).await?;
    let keys: Vec<String> = pairs.iter().map(pair_key).collect();
    let known = memory_verdicts::load(pool, &keys).await?;
    let (mut found, fresh) = judge_pairs(model, pairs, &known).await;
    memory_verdicts::store(pool, &fresh).await?;
    (found.in_style_sheet, found.against_sheet) = covered_by_sheet(pool, model).await?;
    Ok(found)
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
            self.1.lock().expect("asked").push(
                request
                    .messages
                    .iter()
                    .map(|one| one.content.as_str())
                    .collect::<Vec<_>>()
                    .join("\n"),
            );
            let text = self.0.lock().expect("script").pop().unwrap_or("{}");
            Ok(ModelAnswer {
                text: text.to_owned(),
                usage: AiUsage {
                    input_tokens: 0,
                    output_tokens: 0,
                    cost_usd: None,
                    ..AiUsage::default()
                },
            })
        }
    }

    fn said(text: &str) -> Source {
        Source {
            run_id: Some(Uuid::now_v7()),
            label: String::new(),
            text: text.to_owned(),
        }
    }

    fn post(title: &str, text: &str) -> Source {
        Source {
            run_id: None,
            label: title.to_owned(),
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
            origin: None,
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

        let proposals = parse_proposals(answer, Reading::Chats, &messages);

        assert_eq!(proposals.len(), 1);
        assert_eq!(proposals[0].body, "Never use semicolons in posts.");
        assert_eq!(proposals[0].source_run, messages[1].run_id);
        assert_eq!(proposals[0].origin, "You said: “I NEVER use  semicolons”");
    }

    #[test]
    fn a_proposal_with_an_invented_or_tiny_quote_is_dropped() {
        let messages = [said("I never use semicolons in my posts.")];
        let answer = r#"{"notes":[
            {"note":"Prefers tabs.","quote":"I always indent with tabs"},
            {"note":"Short.","quote":"never"},
            {"note":"Never use semicolons.","quote":"never use semicolons"}]}"#;

        let proposals = parse_proposals(answer, Reading::Chats, &messages);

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

        let bodies: Vec<String> = parse_proposals(&answer, Reading::Chats, &messages)
            .into_iter()
            .map(|p| p.body)
            .collect();

        assert_eq!(bodies, ["One", "Two", "Three"]);
    }

    #[test]
    fn a_note_from_a_post_names_the_post_and_allows_more_notes_than_a_chat() {
        let posts = [
            post(
                "Lock-free queues",
                "We say cache line, never cacheline, throughout.",
            ),
            post("Atomics", "Each part ends with a short recap of the idea."),
        ];
        let notes: Vec<String> = (1..=9)
            .map(|n| {
                let (note, quote) = if n % 2 == 1 {
                    (format!("Habit {n}"), "never cacheline")
                } else {
                    (format!("Habit {n}"), "ends with a short recap")
                };
                format!(r#"{{"note":"{note}","quote":"{quote}"}}"#)
            })
            .collect();
        let answer = format!(r#"{{"notes":[{}]}}"#, notes.join(","));

        let proposals = parse_proposals(&answer, Reading::Posts, &posts);

        assert_eq!(proposals.len(), 8);
        assert_eq!(proposals[0].origin, "“never cacheline” in Lock-free queues");
        assert_eq!(proposals[1].origin, "“ends with a short recap” in Atomics");
        assert_eq!(proposals[0].source_run, None);
    }

    #[test]
    fn an_answer_that_is_not_json_proposes_nothing() {
        assert!(
            parse_proposals(
                "Sure! Here you go.",
                Reading::Chats,
                &[said("whatever the owner said")]
            )
            .is_empty()
        );
    }

    #[tokio::test]
    async fn the_model_is_shown_the_owners_messages_and_its_answer_is_guarded() {
        let model = scripted(&[
            r#"{"notes":[{"note":"Posts open with the result.","quote":"open with the result"}]}"#,
        ]);
        let messages = [said("Always open with the result, then the method.")];

        let kept = ["Never uses exclamation marks.".to_owned()];
        let proposals = propose(&model, Reading::Chats, &messages, &kept)
            .await
            .expect("answered");

        assert_eq!(proposals.len(), 1);
        let asked = &model.1.lock().expect("asked")[0];
        assert!(asked.contains("Message 1: Always open with"));
        assert!(asked.contains("- Never uses exclamation marks."), "{asked}");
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

        let found = judge_pairs(&model, pairs, &Known::new()).await.0;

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

        let found = judge_pairs(&model, pairs, &Known::new()).await.0;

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

        let found = judge_pairs(&model, pairs, &Known::new()).await.0;

        assert_eq!(found.weighed, 2);
        assert!(found.contradictions.is_empty() && found.superseded.is_empty());
    }

    #[test]
    fn a_note_counts_as_covered_by_the_sheet_only_with_words_that_are_in_it() {
        let sheet = "Short intros. Code early.\nSpell it lock-free.";
        let answer = r#"{"covered":[{"note":1,"quote":"short intros. code"},{"note":2,"quote":"never use semicolons"},{"note":9,"quote":"Spell it lock-free"}]}"#;

        let said = parse_sheet(answer, sheet, 3).expect("read");

        assert_eq!(said, [Some("short intros. code".to_owned()), None, None]);
        assert_eq!(parse_sheet("I could not tell", sheet, 3), None);
    }
}
