-- A topic's colour is a slot of the active theme, as on the boards (`--c: var(--acc)`), so it follows every theme.
-- The hex becomes an optional custom override (the Settings board's "Systems · on Paper" row); nothing is dropped.
alter table topics
    add column tone text not null default 'acc' check (tone in ('acc', 'fnc', 'vio', 'grn', 'warn', 'bad'));

-- The board pairs each cover motif with one slot: rust acc, dist vio, sec bad, db grn, sys fnc.
update topics set tone = case cover
    when 'rust' then 'acc'
    when 'dist' then 'vio'
    when 'sec'  then 'bad'
    when 'db'   then 'grn'
    else 'fnc'
end
where cover in ('rust', 'dist', 'sec', 'db', 'sys');

alter table topics alter column color drop not null;

-- The hexes migration 0018 seeded were defaults, not the owner's choice; any other hex is theirs and stays as the override.
update topics set color = null
where color in ('#f0703c', '#4a90e8', '#00c896', '#9270e0', '#d957d4', '#ef5350', '#e0a92e');
