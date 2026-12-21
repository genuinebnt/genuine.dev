-- Which memories each run was shown, so the Memory page can answer "why was this recalled": the question it was recalled for.
-- Additive. Rows go with their memory; old rows are trimmed by the daily retention job.
create table agent_memory_recalls (
    run_id uuid not null,
    memory_id uuid not null references agent_memories (id) on delete cascade,
    recalled_at timestamptz not null default now(),
    primary key (run_id, memory_id)
);

create index agent_memory_recalls_by_memory on agent_memory_recalls (memory_id, recalled_at desc);
