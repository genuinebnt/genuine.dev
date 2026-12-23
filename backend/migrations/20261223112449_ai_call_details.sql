-- What the AI page in Analytics needs to know about each request (docs/redesign/AiUsage.html): which model it went to, how
-- long it took, how it ended, who started it and what it was for. Null in rows written before this migration.
alter table ai_calls
    add column provider text,
    add column model text,
    add column took_ms bigint,
    -- A request that did not work is now a row too: rows from before are all requests that did.
    add column outcome text not null default 'ok'
        check (outcome in ('ok', 'cut_off', 'rate_limited', 'day_used_up', 'no_answer', 'stopped', 'failed')),
    add column started_by text check (started_by in ('owner', 'reader', 'itself')),
    -- Shared by the requests of one thing that happened (an answer and its corrections), so the log shows it on one line.
    add column action_id uuid,
    -- Neither is a reference: a run's row goes after a year and a deleted post leaves what it cost.
    add column run_id uuid,
    add column document_id uuid,
    -- A short hash of what was sent, to see the same text go out twice. The text itself is never kept.
    add column sent_hash text,
    -- The tools an assistant's step asked for, by name.
    add column asked_for text[],
    -- How many characters of the request were tools, instructions, earlier conversation, what it read and the question.
    add column held jsonb,
    -- Whether a background job got anything out of it; null when nobody judges.
    add column useful boolean;

create index ai_calls_feature_created_idx on ai_calls (feature, created_at);
create index ai_calls_run_idx on ai_calls (run_id) where run_id is not null;
create index ai_calls_action_idx on ai_calls (action_id) where action_id is not null;

-- Each request is kept for 90 days; its day's totals are kept for good.
create table ai_call_days (
    day           date   not null,
    feature       text   not null,
    model         text   not null default '',
    started_by    text   not null default '',
    requests      bigint not null,
    failed        bigint not null,
    input_tokens  bigint not null,
    output_tokens bigint not null,
    cost_usd      double precision not null default 0,
    primary key (day, feature, model, started_by)
);

-- The log says what ran and on which post, never what was asked. Labels used to open with the owner's own instruction, a
-- question or a picture's description; those words go.
update ai_calls set label = case
        when feature = 'image' then 'Picture'
        when feature = 'analytics' then 'Question about the numbers'
        when feature = 'ask' then 'Question'
        when feature in ('reference-search', 'web-search') then 'Search'
        when label like '% · edit %' then 'Fields edited'
        when feature = 'continue' then 'Continue'
        else 'Rewrite'
    end
 where feature in ('image', 'analytics', 'ask', 'reference-search', 'web-search')
    or (feature in ('rewrite', 'continue')
        and label not like '% · directive eval'
        and label not like 'start a post: %'
        and label not in ('read section', 'review section', 'review across sections', 'make it visual', 'visual pass',
                          'split into a series', 'References · why each fits'));

update ai_calls set started_by = case
        when feature = 'companion' then 'reader'
        when feature in ('embeddings', 'brief', 'glossary') then 'itself'
        else 'owner'
    end
 where started_by is null;
