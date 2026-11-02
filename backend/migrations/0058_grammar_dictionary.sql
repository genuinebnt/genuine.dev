-- Words the grammar checker must never flag as misspelled (editor popover: "Add to dictionary").
-- Seeded with the stack named across the posts; topic and tag names are merged in at check time.
create table grammar_dictionary (
    word     text primary key,
    added_at timestamptz not null default now()
);

insert into grammar_dictionary (word) values
    ('Rust'), ('axum'), ('Postgres'), ('tokio'), ('sqlx'), ('comrak'), ('syntect'), ('Next.js'),
    ('WASM'), ('harper'), ('TipTap'), ('Caddy'), ('Vitest'), ('pgvector'), ('JWT'), ('serde')
on conflict do nothing;
