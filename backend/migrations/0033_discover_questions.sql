-- Discover's "Others asked" (docs/redesign/Discover.dc.html, ADR-061): the
-- questions readers type, so a page can show what else was asked near it.
--
-- One row per question, per visitor, per day. `visitor_hash` is the same
-- daily-rotating, non-identifying hash page_views uses, so the count is
-- "distinct visitor-days that asked this" and a reload or a reader asking twice
-- doesn't inflate it. No IP, no user agent, nothing that outlives the day.
create table discover_question_asks (
    -- `domain::search::question_key`: lowercased words, punctuation dropped.
    question_key  text        not null,
    -- As typed, so the list reads the way people wrote it.
    question      text        not null,
    -- The page that came out nearest, which is what "near" means when a page
    -- or another question asks what else was asked.
    nearest_slug  text        not null,
    visitor_hash  text        not null,
    asked_on      date        not null default current_date,
    asked_at      timestamptz not null default now(),
    primary key (question_key, visitor_hash, asked_on)
);

create index discover_question_asks_nearest_idx on discover_question_asks (nearest_slug);
