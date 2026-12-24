use agent_core::RunId;
use agent_ports::BoxFuture;
use agent_ports::stores::{
    Made, NewProposal, Proposal, ProposalFilter, ProposalId, ProposalState, ProposalStore,
    StoreFailed,
};
use sqlx::PgPool;
use uuid::Uuid;

/// Proposals in the table `agent_proposals`.
#[derive(Debug, Clone)]
pub struct PgProposals {
    pool: PgPool,
}

impl PgProposals {
    /// A store using `pool`. The table must already exist.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn failed(error: impl std::fmt::Display) -> StoreFailed {
    StoreFailed(error.to_string())
}

/// The columns of a [`Row`]; a macro because sqlx only takes SQL that is known at compile time.
macro_rules! columns {
    () => {
        "id, run_id, source, kind, target, payload, base_revision_id, state, reason, journal_id, applied_revision_id, \
         (extract(epoch from created_at) * 1000)::bigint as created_at_ms, \
         (extract(epoch from decided_at) * 1000)::bigint as decided_at_ms"
    };
}

#[derive(sqlx::FromRow)]
struct Row {
    id: Uuid,
    run_id: Option<Uuid>,
    source: String,
    kind: String,
    target: String,
    payload: serde_json::Value,
    base_revision_id: Option<Uuid>,
    state: String,
    reason: Option<String>,
    journal_id: Option<Uuid>,
    applied_revision_id: Option<Uuid>,
    created_at_ms: i64,
    decided_at_ms: Option<i64>,
}

impl TryFrom<Row> for Proposal {
    type Error = StoreFailed;

    fn try_from(row: Row) -> Result<Self, StoreFailed> {
        Ok(Proposal {
            id: ProposalId(row.id),
            asked: NewProposal {
                run: row.run_id.map(RunId),
                source: row.source,
                kind: row.kind,
                target: row.target,
                payload: row.payload,
                base_version: row.base_revision_id,
            },
            state: ProposalState::parse(&row.state)
                .ok_or_else(|| failed(format!("unknown state {:?}", row.state)))?,
            made: Made {
                record: row.journal_id,
                version: row.applied_revision_id,
                note: row.reason,
            },
            created_at_ms: u64::try_from(row.created_at_ms).map_err(failed)?,
            decided_at_ms: row
                .decided_at_ms
                .map(u64::try_from)
                .transpose()
                .map_err(failed)?,
        })
    }
}

impl ProposalStore for PgProposals {
    fn leave<'a>(
        &'a self,
        proposal: NewProposal,
        most: Option<u32>,
    ) -> BoxFuture<'a, Result<Option<Proposal>, StoreFailed>> {
        Box::pin(async move {
            // Counting and writing are one statement, so a loop that leaves many at once stops close to `most`.
            let row: Option<Row> = sqlx::query_as(concat!(
                "insert into agent_proposals (id, run_id, source, kind, target, payload, base_revision_id) \
                 select $1, $2, $3, $4, $5, $6, $7 \
                 where $8::bigint is null or (select count(*) from agent_proposals where state = 'pending') < $8 \
                 returning ",
                columns!()
            ))
            .bind(Uuid::now_v7())
            .bind(proposal.run.map(|run| run.0))
            .bind(proposal.source)
            .bind(proposal.kind)
            .bind(proposal.target)
            .bind(proposal.payload)
            .bind(proposal.base_version)
            .bind(most.map(i64::from))
            .fetch_optional(&self.pool)
            .await
            .map_err(failed)?;
            row.map(Proposal::try_from).transpose()
        })
    }

    fn get(&self, id: ProposalId) -> BoxFuture<'_, Result<Option<Proposal>, StoreFailed>> {
        Box::pin(async move {
            let row: Option<Row> = sqlx::query_as(concat!(
                "select ",
                columns!(),
                " from agent_proposals where id = $1"
            ))
            .bind(id.0)
            .fetch_optional(&self.pool)
            .await
            .map_err(failed)?;
            row.map(Proposal::try_from).transpose()
        })
    }

    fn list<'a>(
        &'a self,
        filter: &'a ProposalFilter,
    ) -> BoxFuture<'a, Result<Vec<Proposal>, StoreFailed>> {
        Box::pin(async move {
            let states: Vec<&str> = filter.states.iter().map(|state| state.as_str()).collect();
            let runs: Option<Vec<Uuid>> = filter
                .runs
                .as_ref()
                .map(|runs| runs.iter().map(|run| run.0).collect());
            let since = filter
                .decided_since_ms
                .map(i64::try_from)
                .transpose()
                .map_err(failed)?;
            let rows: Vec<Row> = sqlx::query_as(concat!(
                "select ",
                columns!(),
                " from agent_proposals \
                 where (cardinality($1::text[]) = 0 or state = any($1)) \
                   and ($2::text is null or kind = $2) \
                   and ($3::text is null or target = $3) \
                   and ($4::uuid[] is null or run_id = any($4)) \
                   and ($5::bigint is null or decided_at >= to_timestamp($5 / 1000.0)) \
                 order by created_at desc, id desc limit $6"
            ))
            .bind(states)
            .bind(&filter.kind)
            .bind(&filter.target)
            .bind(runs)
            .bind(since)
            .bind(filter.limit.map(i64::from))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            rows.into_iter().map(Proposal::try_from).collect()
        })
    }

    fn claim(&self, id: ProposalId) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "update agent_proposals set state = 'accepted', decided_at = now() where id = $1 and state = 'pending'",
            )
            .bind(id.0)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected() == 1)
        })
    }

    fn made(&self, id: ProposalId, made: Made) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "update agent_proposals set journal_id = $2, applied_revision_id = $3, reason = $4 \
                 where id = $1 and state = 'accepted'",
            )
            .bind(id.0)
            .bind(made.record)
            .bind(made.version)
            .bind(made.note)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn went_stale<'a>(
        &'a self,
        id: ProposalId,
        reason: &'a str,
    ) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "update agent_proposals set state = 'stale', reason = $2 where id = $1 and state = 'accepted'",
            )
            .bind(id.0)
            .bind(reason)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn release(&self, id: ProposalId) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "update agent_proposals set state = 'pending', decided_at = null \
                 where id = $1 and state = 'accepted' \
                   and journal_id is null and applied_revision_id is null and reason is null",
            )
            .bind(id.0)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn reject(&self, id: ProposalId) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "update agent_proposals set state = 'rejected', decided_at = coalesce(decided_at, now()) \
                 where id = $1 and state <> 'accepted'",
            )
            .bind(id.0)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected() == 1)
        })
    }
}
