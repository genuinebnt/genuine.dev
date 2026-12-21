-- allow-data-loss: the Performance topic row is removed after every post, subscriber preference and "start here" pick that named it is moved to Systems, so nothing is lost.
-- The site's topics are Rust, Systems, Distributed, Networking, Web, Security and AI (ADR 2026-12-21-seven-major-topics).
-- Security keeps its stored key `infosec`.

-- Rows the owner has already created or edited are left as they are.
insert into topics (key, label, tone, description, cover) values
    ('systems',    'Systems',    'fnc',  'What the machine does underneath: memory, scheduling, I/O, compilers, databases and making it fast.', 'sys'),
    ('networking', 'Networking', 'warn', 'Protocols, sockets and what travels between machines.', 'dist'),
    ('web',        'Web',        'grn',  'Backends, APIs and the browser: how a web product is built and run.', 'sys'),
    ('ai',         'AI',         'acc',  'Models, agents and the systems built around them.', 'db')
on conflict (key) do nothing;

update topics set description = 'What the machine does underneath: memory, scheduling, I/O, compilers, databases and making it fast.'
where key = 'systems' and description = 'What the machine does underneath: memory, scheduling, I/O.';

update topics set description = 'Consensus, replication, partitioning, gossip and CRDTs, each with a worked failure.'
where key = 'distributed' and description = 'Consensus, replication and partitioning, each with a worked failure.';

-- Systems keeps its own picks first, then Performance's, three at most.
update topics set start_here = coalesce((
    select array_agg(slug order by first_position)
    from (
        select slug, min(position) as first_position
        from unnest(topics.start_here || coalesce((select start_here from topics where key = 'performance'), '{}'))
            with ordinality as pick(slug, position)
        group by slug
        order by first_position
        limit 3
    ) kept
), '{}')
where key = 'systems';

update documents
set metadata = jsonb_set(metadata, '{topic}', '"systems"')
where metadata->>'topic' = 'performance';

update subscribers
set topics = (
    select array_agg(distinct case topic when 'performance' then 'systems' else topic end)
    from unnest(topics) as topic
)
where topics && array['performance'];

delete from topics where key = 'performance';
