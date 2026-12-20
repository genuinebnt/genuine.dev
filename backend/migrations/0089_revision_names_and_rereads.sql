-- Editor History (Refresh30 M308): a version the author names, and who made each version.
-- A named version is pinned, so revision pruning never drops it. `author` is "you" for every
-- row written before this migration, which is what they were.
alter table document_revisions
    add column name   text check (name is null or char_length(name) between 1 and 60),
    add column author text not null default 'you' check (author in ('you', 'assistant'));

-- Editor phone Details (Refresh21): which paragraph readers went back to. The reader reports,
-- when a view closes, the paragraph it came back to most and the heading it sits under.
-- Both stay null for a view with no re-read, and for every view from before this migration.
alter table page_views
    add column reread_para    smallint check (reread_para is null or reread_para between 1 and 2000),
    add column reread_section text     check (reread_section is null or char_length(reread_section) <= 80);
