-- AI usage log (docs/redesign IMPLEMENTATION §5.11): one row per provider call, so
-- Settings → AI can show the month's spend against the owner's cap, the recent calls,
-- and enforce the cap server-side before the next call.
--
-- `cost_usd` is the provider's or the model catalog's list price for the counted
-- tokens; it is null when neither knows the model (a local or compatible server), and
-- such a call counts as free against the cap.
create table ai_calls (
    id            bigint generated always as identity primary key,
    feature       text        not null,
    label         text        not null,
    input_tokens  bigint      not null default 0,
    output_tokens bigint      not null default 0,
    cost_usd      double precision,
    created_at    timestamptz not null default now()
);

create index ai_calls_created_at_idx on ai_calls (created_at);
