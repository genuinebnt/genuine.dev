-- Questions the owner pinned to the admin home with their answer (docs/AGENT-PLAN.md §67, board 28 M283). Additive only.
--
-- A row names the turn that was pinned. The card shows the newest answer to the same question at the same place of its
-- conversation, so asking again adds nothing here.
create table agent_pinned_answers (
    run_id    uuid        primary key references agent_thread_turns (run_id) on delete cascade,
    pinned_at timestamptz not null default now()
);
