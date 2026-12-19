-- The ⌘K and editor chats now run as assistant turns (docs/AGENT-PLAN.md §41: chat and run history become one thing).
-- Copy the old conversations into the assistant's threads so they stay in the history list; the old tables are no longer
-- read and stay as they are. Additive: inserts only, and safe to run twice.

insert into agent_threads (id, title, created_at, updated_at)
select id, title, created_at, updated_at
from ai_conversations
on conflict (id) do nothing;

-- A turn is a question and the answer that followed it before the next question. The question's message id is the turn's id.
with questions as (
    select id, conversation_id, content, created_at,
           lead(created_at) over (partition by conversation_id order by created_at, id) as next_question_at
    from ai_messages
    where role = 'user'
)
insert into agent_thread_turns (run_id, thread_id, prompt, answer, status, created_at)
select q.id, q.conversation_id, q.content, a.content,
       case when a.content is null then 'stopped' else 'finished' end,
       q.created_at
from questions q
left join lateral (
    select m.content
    from ai_messages m
    where m.conversation_id = q.conversation_id
      and m.role = 'assistant'
      and m.created_at >= q.created_at
      and (q.next_question_at is null or m.created_at < q.next_question_at)
    order by m.created_at desc
    limit 1
) a on true
on conflict (run_id) do nothing;
