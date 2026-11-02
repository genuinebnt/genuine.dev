-- The glossary (Extras board): terms the author defines once, shown on an A–Z page and as
-- hovercards wherever a term appears in a post. One definition per term, whatever its case.
create table glossary_terms (
    id         uuid primary key,
    term       text not null,
    definition text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create unique index glossary_terms_term_idx on glossary_terms (lower(term));
