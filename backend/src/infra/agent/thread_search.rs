//! Looking through the conversations by what is in them (board `ReplyRateSearch.html`): about a post, with a drawing, liked,
//! from last week. The store knows turns and words only, so what the site keeps beside them (files, thumbs, the journal of
//! changes, the parts of a series) is turned into the runs it belongs to here.

use agent_core::RunId;
use agent_ports::stores::{
    About, ConversationFilter, ConversationId, ProposalFilter, TurnFilter, TurnMark,
};
use sqlx::PgPool;
use uuid::Uuid;

use super::memory_scope::Scope;
use super::stores::Stores;
use super::threads::{self, Listing, ThreadRow};
use crate::error::AppError;

/// A drawing written into an answer. Follows `DRAWING` in `frontend/lib/agent/finished/kinds.ts`, which decides what is shown as
/// one, in the syntax Postgres and Rust share.
const DRAWING: &str = "<svg|```mermaid|:::(flow|diagram|step-by-step|diagram-sequence|mermaid|safe-svg|chart|memory|explore|timeline|trace|toy)([^a-z-]|$)";
/// A code block that names its language, other than a mermaid drawing. One without a language looks the same as the end of any
/// other, so it is not counted.
const CODE: &str = "```([a-ln-z]|m[a-df-z]|me[a-qs-z]|mer[a-ln-z])|:::codebase";
const LINK: &str = "https?://[^ )]";

/// What an answer, or what came of it, can hold.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Has {
    Drawing,
    Code,
    /// A file sent with the question.
    File,
    Link,
    /// Something it changed, undone since or not.
    Change,
}

impl Has {
    /// The filter as an address spells it.
    pub fn parse(name: &str) -> Option<Self> {
        match name {
            "drawing" => Some(Self::Drawing),
            "code" => Some(Self::Code),
            "file" => Some(Self::File),
            "link" => Some(Self::Link),
            "change" => Some(Self::Change),
            _ => None,
        }
    }

    fn written(self) -> Option<&'static str> {
        match self {
            Self::Drawing => Some(DRAWING),
            Self::Code => Some(CODE),
            Self::Link => Some(LINK),
            Self::File | Self::Change => None,
        }
    }

    /// The runs known to have it by what is kept beside the turns.
    fn runs_sql(self) -> Option<&'static str> {
        match self {
            // A drawing put into a post is in the journal; the answer may only say that it was done.
            Self::Drawing => Some(
                "select distinct run_id from action_journal where run_id is not null and parent_id is null
                 and tool in ('docs.insert_diagram', 'docs.change_diagram', 'docs.animate_diagram')",
            ),
            Self::File => Some("select distinct run_id from agent_turn_files"),
            Self::Change => Some(
                "select distinct run_id from action_journal where run_id is not null and parent_id is null",
            ),
            Self::Code | Self::Link => None,
        }
    }

    async fn mark(self, pool: &PgPool) -> Result<TurnMark, AppError> {
        let runs = match self.runs_sql() {
            Some(sql) => sqlx::query_scalar(sql).fetch_all(pool).await?,
            None => Vec::new(),
        };
        Ok(TurnMark {
            runs: as_runs(runs),
            answer: self.written().map(str::to_owned),
        })
    }
}

/// What to look for. What is asked of a turn (`has`, `liked`, `marked_wrong`, the times) must all hold of the same one.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Search {
    pub words: Option<String>,
    pub listing: Listing,
    /// Started over any of these, or having changed any of them.
    pub about: Vec<Scope>,
    pub has: Vec<Has>,
    /// Given a thumbs up.
    pub liked: bool,
    pub marked_wrong: bool,
    /// Only those with something for the owner to answer.
    pub needs_you: bool,
    pub asked_from_ms: Option<u64>,
    pub asked_before_ms: Option<u64>,
}

impl Search {
    /// What the store can look for. `asking` are the conversations whose run waits for the owner right now.
    pub async fn filter(
        &self,
        pool: &PgPool,
        stores: &Stores,
        asking: &[Uuid],
    ) -> Result<ConversationFilter, AppError> {
        let mut marks = Vec::with_capacity(self.has.len() + 1);
        for has in &self.has {
            marks.push(has.mark(pool).await?);
        }
        if self.liked {
            let runs = sqlx::query_scalar("select run_id from agent_answer_ratings where good");
            marks.push(TurnMark {
                runs: as_runs(runs.fetch_all(pool).await?),
                answer: None,
            });
        }
        let words = self.words.as_deref().map(str::trim);
        Ok(ConversationFilter {
            shelf: self.listing.shelf(),
            text: words.filter(|words| !words.is_empty()).map(str::to_owned),
            only: if self.needs_you {
                Some(needing_the_owner(stores, asking).await?)
            } else {
                None
            },
            about: if self.about.is_empty() {
                None
            } else {
                Some(about(pool, &self.about).await?)
            },
            turn: TurnFilter {
                marked_wrong: self.marked_wrong,
                asked_from_ms: self.asked_from_ms,
                asked_before_ms: self.asked_before_ms,
                marks,
            },
            limit: None,
        })
    }
}

/// The conversations `filter` lets through that hold one of `runs`, found some other way than by the words of the filter.
pub async fn holding(
    pool: &PgPool,
    stores: &Stores,
    filter: ConversationFilter,
    runs: &[Uuid],
) -> Result<Vec<ThreadRow>, AppError> {
    let mut filter = ConversationFilter {
        text: None,
        ..filter
    };
    filter.turn.marks.push(TurnMark {
        runs: as_runs(runs.to_vec()),
        answer: None,
    });
    threads::find(pool, stores, filter).await
}

fn as_runs(runs: Vec<Uuid>) -> Vec<RunId> {
    runs.into_iter().map(RunId).collect()
}

async fn needing_the_owner(
    stores: &Stores,
    asking: &[Uuid],
) -> Result<Vec<ConversationId>, AppError> {
    let pending = stores.proposals.list(&ProposalFilter::pending()).await?;
    let runs: Vec<RunId> = pending.iter().filter_map(|one| one.asked.run).collect();
    let turns = stores.conversations.by_run(&runs).await?;
    let asking = asking.iter().copied().map(ConversationId);
    Ok(turns
        .iter()
        .map(|turn| turn.conversation)
        .chain(asking)
        .collect())
}

/// A series stands for its posts too.
async fn about(pool: &PgPool, scopes: &[Scope]) -> Result<About, AppError> {
    let named = |wanted: &str| -> Vec<String> {
        scopes
            .iter()
            .filter(|scope| scope.kind() == wanted)
            .filter_map(|scope| scope.reference().map(str::to_owned))
            .collect()
    };
    let series = named("series");
    let mut posts = named("document");
    let parts: Vec<String> = sqlx::query_scalar(
        "select d.slug from documents d join series s on s.id = d.series_id where s.slug = any($1)",
    )
    .bind(&series)
    .fetch_all(pool)
    .await?;
    posts.extend(parts);
    let runs: Vec<Uuid> = sqlx::query_scalar(
        "select distinct run_id from action_journal where run_id is not null
         and ((target_kind = 'document' and target_id = any($1)) or (target_kind = 'series' and target_id = any($2)))",
    )
    .bind(&posts)
    .bind(&series)
    .fetch_all(pool)
    .await?;
    let subjects = posts
        .into_iter()
        .map(Scope::Post)
        .chain(series.into_iter().map(Scope::Series))
        .filter_map(|scope| scope.subject())
        .collect();
    Ok(About {
        subjects,
        runs: as_runs(runs),
    })
}
