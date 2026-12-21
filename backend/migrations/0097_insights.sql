-- The insights engine's store (docs/AGENT-PLAN.md §38). Additive: three new tables, nothing existing is touched.
-- A finding is one row, named by a stable key (detector + subject), so a run that sees the same thing again updates
-- the row instead of adding a second card, and "dismiss" can be remembered.
create table insights (
    key            text primary key,
    detector       text        not null,
    subject_kind   text        not null,
    subject_id     text        not null,
    severity       text        not null,
    state          text        not null default 'new',
    -- The numbers and names the sentence rests on, each with the question that produced it ("Why" shows them).
    facts          jsonb       not null,
    facts_hash     text        not null,
    headline       text        not null,
    body           text        not null,
    action_label   text,
    action_href    text,
    surfaces       text[]      not null default '{}',
    value          real        not null,
    confidence     real        not null,
    first_seen     timestamptz not null default now(),
    last_seen      timestamptz not null default now(),
    valid_until    timestamptz,
    snoozed_until  timestamptz,
    resolved_at    timestamptz,
    -- A model's rewording, kept only when it passed the number check, and only for the facts it was written for.
    phrased_headline text,
    phrased_body     text,
    phrased_for_hash text
);

create index insights_by_state on insights (state, last_seen desc);

-- Everything that happens to an insight, to count how often each detector is acted on.
create table insight_events (
    id       bigint generated always as identity primary key,
    key      text        not null,
    detector text        not null,
    event    text        not null,
    at       timestamptz not null default now()
);

create index insight_events_by_detector on insight_events (detector, at desc);

-- One switch per detector. A detector with no row is on.
create table insight_prefs (
    detector   text primary key,
    enabled    boolean     not null default true,
    updated_at timestamptz not null default now()
);
