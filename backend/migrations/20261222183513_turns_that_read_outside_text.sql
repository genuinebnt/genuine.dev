-- Whether a turn's run held text people outside wrote (docs/AGENT-PLAN.md §46 T1). Its answer may repeat that text, so a
-- question that goes on from it, or a search that finds it, counts as having read it too.
-- Additive: one defaulted column, filled for the turns whose step log says so and those that carried a file.

alter table agent_thread_turns
    add column outside_text boolean not null default false;

update agent_thread_turns turn
set outside_text = true
where exists (
    select 1
    from agent_run_steps step
    where step.run_id = turn.run_id
      and step.kind = 'tool_result'
      and step.payload -> 'event' -> 'outcome' ->> 'outside_text' = 'true'
)
or exists (select 1 from agent_turn_files file where file.run_id = turn.run_id);
