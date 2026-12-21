-- Additive only: see docs/DEPLOY.md.
-- What the owner did with each AI proposal (docs/AGENT-PLAN.md §47 kill criteria, board A10): one row per decision, so a
-- feature's accepted rate is counted from what happened, never guessed. `kind` is the proposal's own label ("Shorten",
-- "Review", "Cut to N"), the words the owner sees on its card.
create table ai_outcomes (
    id         bigint generated always as identity primary key,
    kind       text        not null check (char_length(kind) between 1 and 60),
    outcome    text        not null check (outcome in ('accepted', 'rejected')),
    created_at timestamptz not null default now()
);

create index ai_outcomes_created_at_idx on ai_outcomes (created_at);
