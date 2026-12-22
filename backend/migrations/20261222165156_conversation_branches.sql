-- A conversation can be taken up again from an earlier point (docs/AGENT-PLAN.md §41): each turn says which turn it follows, and
-- the conversation says which turn it now ends at, so going another way keeps the turns it leaves. Additive: existing turns are
-- linked in the order they were asked, which is the order they are read in today.

alter table agent_thread_turns
    add column after_run uuid references agent_thread_turns (run_id) on delete set null,
    -- What the model was given besides the question, as sizes and names: [{kind, count, chars, names}]. Empty for older turns.
    add column given jsonb not null default '[]';

alter table agent_threads
    add column tip_run uuid references agent_thread_turns (run_id) on delete set null,
    -- What the owner took out of this conversation's context: style_sheet, memories, earlier, found.
    add column left_out text[] not null default '{}';

update agent_thread_turns t
set after_run = o.before
from (
    select run_id, lag(run_id) over (partition by thread_id order by created_at, run_id) as before
    from agent_thread_turns
) o
where o.run_id = t.run_id and o.before is not null;

update agent_threads h
set tip_run = o.run_id
from (
    select distinct on (thread_id) thread_id, run_id
    from agent_thread_turns
    order by thread_id, created_at desc, run_id desc
) o
where o.thread_id = h.id;

create index agent_thread_turns_after on agent_thread_turns (after_run);

-- The turns that lead to `last_run`, itself included, in no order.
create function agent_turns_to(last_run uuid) returns table (run_id uuid)
language sql stable as $$
    with recursive walked as (
        select t.run_id, t.after_run from agent_thread_turns t where t.run_id = last_run
        union
        select t.run_id, t.after_run from agent_thread_turns t join walked on t.run_id = walked.after_run
    )
    select walked.run_id from walked
$$;
