-- Live cards the owner pins to the admin home (refresh board 28, M283).
--
-- One row per card kind (`domain::PinKind`), so a card is pinned once. A card that is not "live" keeps the last
-- reading here, and says when it was taken; a live card is counted when the page asks and keeps nothing.
create table pinned_cards (
    id          uuid        primary key,
    kind        text        not null unique,
    position    int         not null default 0,
    pinned_at   timestamptz not null default now(),
    last_run_at timestamptz,
    value       bigint,
    -- A short second line to the number, such as "▲ 12%".
    note        text
);
