//! Saved routines (docs/AGENT-PLAN.md §45): where they are kept, the slots that say when each was due, and the events that
//! start them. What a definition means and the rules for missed, overlapping and failing runs are in `agent-workflow`; this
//! file is the database half of them.

use agent_workflow::Timestamp;
use agent_workflow::policy::{self, Decision, OverlapDecision};
use agent_workflow::{Known, Missed, Rule, Trigger, Workflow};
use serde::Serialize;
use serde_json::{Value, json};
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::events::{Consumer, Event};

/// A published post became public (by the owner's save or the clock).
pub const POST_PUBLISHED: &str = "post.published";
/// A reader left a comment.
pub const COMMENT_CREATED: &str = "comment.created";
/// The events a workflow may listen for. The run events are left out on purpose: a workflow that starts on a run failing
/// could start itself again by failing.
pub const KNOWN_EVENTS: &[&str] = &[POST_PUBLISHED, COMMENT_CREATED];

/// The most slots made for one schedule in one pass, so a rule that fires every minute and an app that was off for a week
/// does not fill the table in one go.
const MAX_SLOTS_PER_PASS: usize = 50;

/// What the host can run, for checking a definition.
pub fn known(agents: impl IntoIterator<Item = String>) -> Known {
    Known {
        agents: agents.into_iter().collect(),
        events: KNOWN_EVENTS.iter().map(|kind| (*kind).to_owned()).collect(),
    }
}

/// A routine as stored.
#[derive(Debug, Clone)]
pub struct Stored {
    pub id: Uuid,
    pub workflow: Workflow,
    pub enabled: bool,
    pub version: i32,
    pub hash: String,
    pub consecutive_failures: i32,
    pub disabled_reason: Option<String>,
    pub schedule_from: OffsetDateTime,
}

#[derive(FromRow)]
struct StoredRow {
    id: Uuid,
    enabled: bool,
    version: i32,
    definition: Value,
    hash: String,
    consecutive_failures: i32,
    disabled_reason: Option<String>,
    schedule_from: OffsetDateTime,
}

macro_rules! stored_columns {
    () => {
        "id, enabled, version, definition, hash, consecutive_failures, disabled_reason, schedule_from"
    };
}

impl StoredRow {
    fn read(self) -> Option<Stored> {
        match serde_json::from_value::<Workflow>(self.definition) {
            Ok(workflow) => Some(Stored {
                id: self.id,
                workflow,
                enabled: self.enabled,
                version: self.version,
                hash: self.hash,
                consecutive_failures: self.consecutive_failures,
                disabled_reason: self.disabled_reason,
                schedule_from: self.schedule_from,
            }),
            Err(error) => {
                tracing::warn!(%error, workflow = %self.id, "a stored workflow no longer reads and is left out");
                None
            }
        }
    }
}

/// Every routine, by name.
pub async fn list(pool: &PgPool) -> Result<Vec<Stored>, AppError> {
    let rows: Vec<StoredRow> = sqlx::query_as(concat!(
        "select ",
        stored_columns!(),
        " from agent_workflows order by name"
    ))
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().filter_map(StoredRow::read).collect())
}

/// One routine.
pub async fn get(pool: &PgPool, name: &str) -> Result<Option<Stored>, AppError> {
    let row: Option<StoredRow> = sqlx::query_as(concat!(
        "select ",
        stored_columns!(),
        " from agent_workflows where name = $1"
    ))
    .bind(name)
    .fetch_optional(pool)
    .await?;
    Ok(row.and_then(StoredRow::read))
}

/// Saves a checked definition. A new routine starts switched off. A changed one gets the next version number, and one that
/// changed its schedule only makes slots for times after now.
pub async fn save(pool: &PgPool, workflow: &Workflow) -> Result<Stored, AppError> {
    let definition =
        serde_json::to_value(workflow).map_err(|error| AppError::Validation(error.to_string()))?;
    let hash = workflow.hash();
    let mut tx = pool.begin().await?;
    let existing: Option<(Uuid, i32, String, Value)> = sqlx::query_as(
        "select id, version, hash, definition from agent_workflows where name = $1 for update",
    )
    .bind(&workflow.name)
    .fetch_optional(&mut *tx)
    .await?;
    let id = match existing {
        None => {
            let id: Uuid = sqlx::query_scalar(
                "insert into agent_workflows (name, definition, hash) values ($1, $2, $3) returning id",
            )
            .bind(&workflow.name)
            .bind(&definition)
            .bind(&hash)
            .fetch_one(&mut *tx)
            .await?;
            sqlx::query("insert into agent_workflow_versions (workflow_id, version, definition, hash) values ($1, 1, $2, $3)")
                .bind(id)
                .bind(&definition)
                .bind(&hash)
                .execute(&mut *tx)
                .await?;
            id
        }
        Some((id, _, old_hash, _)) if old_hash == hash => id,
        Some((id, version, _, old_definition)) => {
            let schedule_changed = old_definition.get("trigger") != definition.get("trigger");
            sqlx::query(
                "update agent_workflows set definition = $2, hash = $3, version = version + 1, updated_at = now(), \
                 schedule_from = case when $4 then now() else schedule_from end where id = $1",
            )
            .bind(id)
            .bind(&definition)
            .bind(&hash)
            .bind(schedule_changed)
            .execute(&mut *tx)
            .await?;
            sqlx::query("insert into agent_workflow_versions (workflow_id, version, definition, hash) values ($1, $2, $3, $4)")
                .bind(id)
                .bind(version + 1)
                .bind(&definition)
                .bind(&hash)
                .execute(&mut *tx)
                .await?;
            id
        }
    };
    tx.commit().await?;
    let row: StoredRow = sqlx::query_as(concat!(
        "select ",
        stored_columns!(),
        " from agent_workflows where id = $1"
    ))
    .bind(id)
    .fetch_one(pool)
    .await?;
    row.read()
        .ok_or_else(|| AppError::Validation("the workflow could not be read back".into()))
}

/// Turns a routine on or off. Turning it on clears a failure count and the reason it was switched off, and starts its
/// schedule from now; turning it off leaves nothing waiting to start by itself later.
pub async fn set_enabled(pool: &PgPool, name: &str, on: bool) -> Result<bool, AppError> {
    let mut tx = pool.begin().await?;
    let id: Option<Uuid> = sqlx::query_scalar(
        "update agent_workflows set enabled = $2, updated_at = now(), \
         consecutive_failures = case when $2 then 0 else consecutive_failures end, \
         disabled_reason = case when $2 then null else disabled_reason end, \
         schedule_from = case when $2 then now() else schedule_from end \
         where name = $1 returning id",
    )
    .bind(name)
    .bind(on)
    .fetch_optional(&mut *tx)
    .await?;
    let Some(id) = id else { return Ok(false) };
    if !on {
        sqlx::query(
            "update agent_workflow_slots set state = 'skipped', note = 'the workflow was switched off', ended_at = now() \
             where workflow_id = $1 and state in ('due', 'waiting')",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(true)
}

/// Removes a routine with its versions and slots.
pub async fn delete(pool: &PgPool, name: &str) -> Result<bool, AppError> {
    Ok(sqlx::query("delete from agent_workflows where name = $1")
        .bind(name)
        .execute(pool)
        .await?
        .rows_affected()
        > 0)
}

/// One time a routine was due.
#[derive(Debug, Clone, FromRow, Serialize)]
pub struct SlotRow {
    pub id: Uuid,
    pub trigger: String,
    #[serde(with = "time::serde::rfc3339")]
    pub due_at: OffsetDateTime,
    pub version: i32,
    pub state: String,
    pub note: Option<String>,
    pub thread_id: Option<Uuid>,
    pub cost_micros: i64,
    #[serde(with = "time::serde::rfc3339::option")]
    pub started_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub ended_at: Option<OffsetDateTime>,
}

/// The latest slots of a routine, newest first.
pub async fn recent_slots(pool: &PgPool, id: Uuid, limit: i64) -> Result<Vec<SlotRow>, AppError> {
    Ok(sqlx::query_as(
        "select id, trigger, due_at, version, state, note, thread_id, cost_micros, started_at, ended_at \
         from agent_workflow_slots where workflow_id = $1 order by due_at desc, created_at desc limit $2",
    )
    .bind(id)
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

fn instant(at: OffsetDateTime) -> Option<Timestamp> {
    Timestamp::from_second(at.unix_timestamp()).ok()
}

fn moment(at: Timestamp) -> Option<OffsetDateTime> {
    OffsetDateTime::from_unix_timestamp(at.as_second()).ok()
}

/// The next `count` times a schedule fires after `from`, for showing before and after a routine is saved.
pub fn upcoming(trigger: &Trigger, from: OffsetDateTime, count: usize) -> Vec<OffsetDateTime> {
    let Trigger::Schedule { rule, zone } = trigger else {
        return Vec::new();
    };
    let (Ok(rule), Ok(zone), Some(from)) = (
        Rule::parse(rule),
        agent_workflow::schedule::zone(zone),
        instant(from),
    ) else {
        return Vec::new();
    };
    rule.next_n(&zone, from, count)
        .into_iter()
        .filter_map(moment)
        .collect()
}

/// Makes a slot for every time a schedule came due since its last one (or since it was switched on), at most
/// [`MAX_SLOTS_PER_PASS`] a routine. Returns how many were made.
pub async fn make_schedule_slots(pool: &PgPool, now: OffsetDateTime) -> Result<u64, AppError> {
    let mut made = 0;
    for stored in list(pool)
        .await?
        .into_iter()
        .filter(|stored| stored.enabled)
    {
        let Trigger::Schedule { rule, zone } = &stored.workflow.trigger else {
            continue;
        };
        let (Ok(rule), Ok(zone), Some(now_ts)) = (
            Rule::parse(rule),
            agent_workflow::schedule::zone(zone),
            instant(now),
        ) else {
            continue;
        };
        let last: Option<OffsetDateTime> = sqlx::query_scalar(
            "select max(due_at) from agent_workflow_slots where workflow_id = $1 and trigger = 'schedule'",
        )
        .bind(stored.id)
        .fetch_one(pool)
        .await?;
        let from = last.map_or(stored.schedule_from, |last| last.max(stored.schedule_from));
        let Some(mut at) = instant(from) else {
            continue;
        };
        for _ in 0..MAX_SLOTS_PER_PASS {
            let Some(next) = rule.next_after(&zone, at) else {
                break;
            };
            if next > now_ts {
                break;
            }
            let Some(due) = moment(next) else { break };
            let inserted = sqlx::query(
                "insert into agent_workflow_slots (workflow_id, key, trigger, due_at, version) \
                 values ($1, $2, 'schedule', $3, $4) on conflict (key) do nothing",
            )
            .bind(stored.id)
            .bind(format!("schedule:{}:{}", stored.id, next.as_second()))
            .bind(due)
            .bind(stored.version)
            .execute(pool)
            .await?;
            made += inserted.rows_affected();
            at = next;
        }
    }
    Ok(made)
}

/// Makes a slot for a run the owner asked for.
pub async fn make_manual_slot(pool: &PgPool, stored: &Stored) -> Result<Uuid, AppError> {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into agent_workflow_slots (id, workflow_id, key, trigger, due_at, version) \
         values ($1, $2, $3, 'manual', now(), $4)",
    )
    .bind(id)
    .bind(stored.id)
    .bind(format!("manual:{id}"))
    .bind(stored.version)
    .execute(pool)
    .await?;
    Ok(id)
}

/// A slot that is to start now.
#[derive(Debug, Clone)]
pub struct Start {
    pub slot: Uuid,
    pub due_at: OffsetDateTime,
    pub trigger: String,
    pub event: Option<Value>,
    pub stored: Stored,
}

/// What a pass over the due slots decided.
#[derive(Debug, Default)]
pub struct Claimed {
    /// The slots to start.
    pub start: Vec<Start>,
    /// Runs of earlier slots that a newer one stopped.
    pub cancel: Vec<Uuid>,
}

#[derive(FromRow)]
struct DueRow {
    id: Uuid,
    workflow_id: Uuid,
    trigger: String,
    due_at: OffsetDateTime,
    event: Option<Value>,
    state: String,
}

/// Looks at every slot that is due and decides, per routine, what happens to it: runs, is missed, is skipped because the last
/// run is still going, or waits for it. Each slot is claimed by one server only (`for update skip locked`).
pub async fn claim(pool: &PgPool, now: OffsetDateTime) -> Result<Claimed, AppError> {
    let mut tx = pool.begin().await?;
    let due: Vec<DueRow> = sqlx::query_as(
        "select s.id, s.workflow_id, s.trigger, s.due_at, s.event, s.state \
         from agent_workflow_slots s join agent_workflows w on w.id = s.workflow_id \
         where s.state in ('due', 'waiting') and s.due_at <= $1 and (w.enabled or s.trigger = 'manual') \
         order by s.due_at for update of s skip locked limit 100",
    )
    .bind(now)
    .fetch_all(&mut *tx)
    .await?;
    let mut claimed = Claimed::default();
    let mut workflow_ids: Vec<Uuid> = due.iter().map(|row| row.workflow_id).collect();
    workflow_ids.sort();
    workflow_ids.dedup();
    for workflow_id in workflow_ids {
        let row: StoredRow = sqlx::query_as(concat!(
            "select ",
            stored_columns!(),
            " from agent_workflows where id = $1"
        ))
        .bind(workflow_id)
        .fetch_one(&mut *tx)
        .await?;
        let Some(stored) = row.read() else { continue };
        let mine: Vec<&DueRow> = due
            .iter()
            .filter(|row| row.workflow_id == workflow_id)
            .collect();
        decide_workflow(&mut tx, &stored, &mine, now, &mut claimed).await?;
    }
    tx.commit().await?;
    Ok(claimed)
}

async fn decide_workflow(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    stored: &Stored,
    due: &[&DueRow],
    now: OffsetDateTime,
    claimed: &mut Claimed,
) -> Result<(), AppError> {
    let Some(now_ts) = instant(now) else {
        return Ok(());
    };
    // Only slots of the clock can be missed: an event or a press of Run is wanted now, and one that waited was already judged.
    let judged: Vec<(&DueRow, Decision)> = {
        let fresh: Vec<&&DueRow> = due
            .iter()
            .filter(|row| row.trigger == "schedule" && row.state == "due")
            .collect();
        let times: Vec<Timestamp> = fresh.iter().filter_map(|row| instant(row.due_at)).collect();
        let verdicts = policy::decide_missed(stored.workflow.missed, now_ts, &times);
        let mut judged: Vec<(&DueRow, Decision)> = fresh
            .iter()
            .zip(verdicts)
            .map(|(row, (_, verdict))| (**row, verdict))
            .collect();
        judged.extend(
            due.iter()
                .filter(|row| !(row.trigger == "schedule" && row.state == "due"))
                .map(|row| (*row, Decision::Run)),
        );
        judged.sort_by_key(|(row, _)| row.due_at);
        judged
    };
    let mut running: bool = sqlx::query_scalar(
        "select exists (select 1 from agent_workflow_slots where workflow_id = $1 and state = 'running')",
    )
    .bind(stored.id)
    .fetch_one(&mut **tx)
    .await?;
    let mut waiting: bool = sqlx::query_scalar(
        "select exists (select 1 from agent_workflow_slots where workflow_id = $1 and state = 'waiting' and not (id = any($2)))",
    )
    .bind(stored.id)
    .bind(due.iter().map(|row| row.id).collect::<Vec<_>>())
    .fetch_one(&mut **tx)
    .await?;
    for (row, verdict) in judged {
        if let Decision::Missed(why) = verdict {
            end_slot(tx, row.id, "missed", why).await?;
            continue;
        }
        match policy::decide_overlap(
            stored.workflow.overlap,
            running,
            waiting && row.state != "waiting",
        ) {
            OverlapDecision::Start => {
                sqlx::query("update agent_workflow_slots set state = 'running', started_at = now() where id = $1")
                    .bind(row.id)
                    .execute(&mut **tx)
                    .await?;
                running = true;
                claimed.start.push(Start {
                    slot: row.id,
                    due_at: row.due_at,
                    trigger: row.trigger.clone(),
                    event: row.event.clone(),
                    stored: stored.clone(),
                });
            }
            OverlapDecision::Skip => {
                end_slot(tx, row.id, "skipped", "the last run was still going").await?;
            }
            OverlapDecision::Wait => {
                sqlx::query("update agent_workflow_slots set state = 'waiting', note = 'waiting for the last run to end' where id = $1")
                    .bind(row.id)
                    .execute(&mut **tx)
                    .await?;
                waiting = true;
            }
            OverlapDecision::CancelThenStart => {
                let old: Vec<(Uuid, Vec<Uuid>)> = sqlx::query_as(
                    "update agent_workflow_slots set state = 'stopped', note = 'stopped for a newer run', ended_at = now() \
                     where workflow_id = $1 and state = 'running' returning id, run_ids",
                )
                .bind(stored.id)
                .fetch_all(&mut **tx)
                .await?;
                claimed
                    .cancel
                    .extend(old.into_iter().flat_map(|(_, runs)| runs));
                sqlx::query("update agent_workflow_slots set state = 'running', started_at = now() where id = $1")
                    .bind(row.id)
                    .execute(&mut **tx)
                    .await?;
                running = true;
                claimed.start.push(Start {
                    slot: row.id,
                    due_at: row.due_at,
                    trigger: row.trigger.clone(),
                    event: row.event.clone(),
                    stored: stored.clone(),
                });
            }
        }
    }
    Ok(())
}

async fn end_slot(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    slot: Uuid,
    state: &str,
    note: &str,
) -> Result<(), AppError> {
    sqlx::query(
        "update agent_workflow_slots set state = $2, note = $3, ended_at = now() where id = $1",
    )
    .bind(slot)
    .bind(state)
    .bind(note)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Notes the thread and run a slot is using, so the owner can open them.
pub async fn attach(pool: &PgPool, slot: Uuid, thread: Uuid, run: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "update agent_workflow_slots set thread_id = $2, run_ids = array_append(run_ids, $3) where id = $1",
    )
    .bind(slot)
    .bind(thread)
    .bind(run)
    .execute(pool)
    .await?;
    Ok(())
}

/// Adds what a step cost to its slot.
pub async fn add_cost(pool: &PgPool, slot: Uuid, micros: u64) -> Result<(), AppError> {
    sqlx::query("update agent_workflow_slots set cost_micros = cost_micros + $2 where id = $1")
        .bind(slot)
        .bind(i64::try_from(micros).unwrap_or(i64::MAX))
        .execute(pool)
        .await?;
    Ok(())
}

/// What a routine's runs cost since the start of this month (UTC), in millionths of a dollar.
pub async fn month_cost(pool: &PgPool, workflow: Uuid) -> Result<u64, AppError> {
    let micros: Option<i64> = sqlx::query_scalar(
        "select sum(cost_micros)::bigint from agent_workflow_slots \
         where workflow_id = $1 and started_at >= date_trunc('month', now())",
    )
    .bind(workflow)
    .fetch_one(pool)
    .await?;
    Ok(u64::try_from(micros.unwrap_or(0)).unwrap_or(0))
}

/// How a started slot ended.
pub enum Ended {
    Done(String),
    Failed(String),
}

/// Closes a slot that is running (a slot something else already closed, such as a newer run stopping it, is left alone) and
/// counts the outcome against the routine. Returns the reason when this failure switched the routine off.
pub async fn finish(
    pool: &PgPool,
    stored: &Stored,
    slot: Uuid,
    ended: Ended,
) -> Result<Option<String>, AppError> {
    let (state, note) = match &ended {
        Ended::Done(note) => ("done", note.as_str()),
        Ended::Failed(note) => ("failed", note.as_str()),
    };
    let closed = sqlx::query(
        "update agent_workflow_slots set state = $2, note = $3, ended_at = now() where id = $1 and state = 'running'",
    )
    .bind(slot)
    .bind(state)
    .bind(note)
    .execute(pool)
    .await?;
    if closed.rows_affected() == 0 {
        return Ok(None);
    }
    match ended {
        Ended::Done(_) => {
            sqlx::query("update agent_workflows set consecutive_failures = 0 where id = $1")
                .bind(stored.id)
                .execute(pool)
                .await?;
            Ok(None)
        }
        Ended::Failed(why) => {
            let failures: i32 = sqlx::query_scalar(
                "update agent_workflows set consecutive_failures = consecutive_failures + 1 where id = $1 returning consecutive_failures",
            )
            .bind(stored.id)
            .fetch_one(pool)
            .await?;
            if !policy::disables(u32::try_from(failures).unwrap_or(0)) {
                return Ok(None);
            }
            let reason = format!(
                "It failed {failures} times in a row; the last time: {why}. Nothing was changed. Fix the cause, then turn it back on."
            );
            sqlx::query(
                "update agent_workflows set enabled = false, disabled_reason = $2, updated_at = now() where id = $1",
            )
            .bind(stored.id)
            .bind(&reason)
            .execute(pool)
            .await?;
            Ok(Some(reason))
        }
    }
}

/// At start-up: a slot still marked running belongs to a process that is gone. It is not tried again, because its steps may
/// already have left proposals.
pub async fn close_interrupted(pool: &PgPool) -> Result<u64, AppError> {
    Ok(sqlx::query(
        "update agent_workflow_slots set state = 'failed', note = 'the server restarted while this ran', ended_at = now() \
         where state = 'running'",
    )
    .execute(pool)
    .await?
    .rows_affected())
}

/// Turns recorded events into slots of the routines that listen for them.
pub struct WorkflowEvents {
    pool: PgPool,
}

impl WorkflowEvents {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl Consumer for WorkflowEvents {
    fn name(&self) -> &'static str {
        "agent.workflows"
    }

    fn wants(&self, kind: &str) -> bool {
        KNOWN_EVENTS.contains(&kind)
    }

    async fn handle(&self, event: &Event) -> Result<(), AppError> {
        let seen = json!({ "kind": event.kind, "at": event.at.unix_timestamp(), "payload": event.payload });
        for stored in list(&self.pool)
            .await?
            .into_iter()
            .filter(|stored| stored.enabled)
        {
            let Trigger::Event { events } = &stored.workflow.trigger else {
                continue;
            };
            if !events.contains(&event.kind) {
                continue;
            }
            // The event's id in the key makes a repeated hand-over (at least once) a no-op.
            sqlx::query(
                "insert into agent_workflow_slots (workflow_id, key, trigger, due_at, event, version) \
                 values ($1, $2, 'event', now(), $3, $4) on conflict (key) do nothing",
            )
            .bind(stored.id)
            .bind(format!("event:{}:{}", stored.id, event.id))
            .bind(&seen)
            .bind(stored.version)
            .execute(&self.pool)
            .await?;
        }
        Ok(())
    }
}

/// How a routine's missed runs are described next to its schedule.
pub fn missed_words(missed: Missed) -> &'static str {
    match missed {
        Missed::Skip => "skip",
        Missed::RunOnce => "run once",
        Missed::RunAll => "run all",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_events_a_routine_may_listen_for_never_include_a_run_ending() {
        assert!(KNOWN_EVENTS.iter().all(|kind| !kind.starts_with("agent.")));
    }

    #[test]
    fn upcoming_times_are_the_rules_next_firings_and_empty_for_other_triggers() {
        let trigger = Trigger::Schedule {
            rule: "0 8 * * mon".into(),
            zone: "Asia/Kolkata".into(),
        };
        let from = OffsetDateTime::from_unix_timestamp(1_766_188_800).expect("a time");

        let found = upcoming(&trigger, from, 5);

        assert_eq!(found.len(), 5);
        assert!(
            found
                .windows(2)
                .all(|pair| pair[1] - pair[0] == time::Duration::days(7))
        );
        assert!(upcoming(&Trigger::Manual, from, 5).is_empty());
    }
}
