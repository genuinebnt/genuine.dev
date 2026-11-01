-- allow-data-loss: metadata.series and the topic_colors setting are copied into the new series and topics tables above their removal, so nothing is lost.
-- The series record (docs/redesign IMPLEMENTATION §5.1).
--
-- A series used to be a name repeated in every part's `metadata.series`, so it
-- had nowhere to keep a description or a status, and a typo in one part split
-- it in two. It is now a row, and a part points at it with `series_id` plus its
-- 1-based `series_part`.

create table series (
    id            uuid        primary key default gen_random_uuid(),
    slug          text        not null unique,
    name          text        not null,
    description   text        not null default '',
    status        text        not null default 'in_progress'
                              check (status in ('in_progress', 'complete')),
    -- Titles of parts announced but not written yet, in reading order after the
    -- written ones (the Series board's "Part 4 planned").
    planned_parts text[]      not null default '{}',
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);

alter table documents
    add column series_id   uuid references series (id) on delete set null,
    add column series_part int,
    add constraint documents_series_part_pairs
        check ((series_id is null) = (series_part is null) and (series_part is null or series_part >= 1)),
    -- Deferred so a reorder can renumber every part in one statement.
    add constraint documents_series_part_unique
        unique (series_id, series_part) deferrable initially deferred;

-- One series per distinct name. The slug is the name lowercased with every run
-- of other characters turned into one hyphen, the same rule as `Slug::from_title`.
insert into series (slug, name)
select distinct on (slug) slug, name
from (
    select
        trim(both '-' from regexp_replace(lower(trim(metadata->'series'->>'name')), '[^a-z0-9]+', '-', 'g')) as slug,
        trim(metadata->'series'->>'name') as name
    from documents
    where coalesce(trim(metadata->'series'->>'name'), '') <> ''
) named
where slug <> ''
order by slug, name;

-- Parts keep their authored order; a duplicate or missing number falls back to
-- publication order, and the result is renumbered 1..n with no gaps.
update documents d
set series_id = placed.series_id, series_part = placed.part
from (
    select
        doc.id,
        s.id as series_id,
        row_number() over (
            partition by s.id
            order by
                case when doc.metadata->'series'->>'part' ~ '^\s*\d+\s*$'
                     then trim(doc.metadata->'series'->>'part')::int end nulls last,
                doc.published_at nulls last,
                doc.slug
        ) as part
    from documents doc
    join series s
      on s.slug = trim(both '-' from regexp_replace(lower(trim(doc.metadata->'series'->>'name')), '[^a-z0-9]+', '-', 'g'))
) placed
where d.id = placed.id;

update documents set metadata = metadata - 'series' where metadata ? 'series';

create index documents_series_idx on documents (series_id, series_part) where series_id is not null;

-- The topic record (docs/redesign IMPLEMENTATION §5.15). Topics were seven
-- colours hard-coded in the frontend plus owner overrides in
-- `site_settings.topic_colors`; the Writing, Topic and Home boards also give
-- each one a label, a description and a cover motif, so it is now a row.
create table topics (
    key         text primary key check (key ~ '^[a-z][a-z0-9-]{0,39}$'),
    label       text not null,
    color       text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
    description text not null default '',
    cover       text not null default 'sys' check (cover in ('rust', 'dist', 'sec', 'db', 'sys'))
);

insert into topics (key, label, color, description, cover) values
    ('rust',        'Rust',        '#f0703c', 'Ownership, concurrency and lock-free code, written from the mechanics up.', 'rust'),
    ('distributed', 'Distributed', '#4a90e8', 'Consensus, replication and partitioning, each with a worked failure.', 'dist'),
    ('infosec',     'Security',    '#00c896', 'Web security from recon to a report that gets read.', 'sec'),
    ('systems',     'Systems',     '#9270e0', 'What the machine does underneath: memory, scheduling, I/O.', 'sys'),
    ('performance', 'Performance', '#d957d4', 'Measuring first, then making it fast.', 'sys'),
    ('ctf',         'CTF',         '#ef5350', 'Capture-the-flag write-ups.', 'sec'),
    ('compilers',   'Compilers',   '#e0a92e', 'Lexers, parsers and the trees between them.', 'db');

-- The owner's overrides win over the defaults; topics they added get their key as the label.
insert into topics (key, label, color)
select override->>'key', initcap(replace(override->>'key', '-', ' ')), override->>'color'
from site_settings,
     jsonb_array_elements(case when jsonb_typeof(value) = 'array' then value else '[]' end) as override
where site_settings.key = 'topic_colors'
  and override->>'key' ~ '^[a-z][a-z0-9-]{0,39}$'
  and override->>'color' ~ '^#[0-9a-fA-F]{6}$'
on conflict (key) do update set color = excluded.color;

delete from site_settings where key = 'topic_colors';
