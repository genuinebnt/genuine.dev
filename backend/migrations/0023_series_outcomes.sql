-- The Series board's "What you'll be able to do" cards: per series, a short list of
-- { label, part, text, diagram } that the owner writes in the Library. Shape and limits
-- live in `domain::SeriesOutcome`; the column only promises a JSON array.
alter table series
    add column outcomes jsonb not null default '[]'::jsonb
        check (jsonb_typeof(outcomes) = 'array');
