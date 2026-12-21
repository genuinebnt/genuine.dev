-- allow-data-loss: the Rust topic row is removed after every post, subscriber preference and "start here" pick that named it is moved to Systems, so nothing is lost; posts keep their `rust` tag.
-- The site's topics are Systems, Distributed, Networking, Web, Security and AI (ADR 2026-12-21-six-major-topics).

update topics set start_here = coalesce((
    select array_agg(slug order by first_position)
    from (
        select slug, min(position) as first_position
        from unnest(topics.start_here || coalesce((select start_here from topics where key = 'rust'), '{}'))
            with ordinality as pick(slug, position)
        group by slug
        order by first_position
        limit 3
    ) kept
), '{}')
where key = 'systems';

update documents
set metadata = jsonb_set(metadata, '{topic}', '"systems"')
where metadata->>'topic' = 'rust';

update subscribers
set topics = (
    select array_agg(distinct case topic when 'rust' then 'systems' else topic end)
    from unnest(topics) as topic
)
where topics && array['rust'];

delete from topics where key = 'rust';
