-- Topics readers asked for when a search found nothing ("Suggest it as a topic").
-- One row per distinct wording, counting repeat asks, so the owner sees what is wanted most.
create table search_suggestions (
    query_key    text primary key,
    query        text not null,
    asked        int not null default 1,
    first_asked  timestamptz not null default now(),
    last_asked   timestamptz not null default now()
);
