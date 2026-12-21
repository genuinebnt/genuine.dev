-- allow-data-loss: the CTF and Compilers topic rows are removed after every post and subscriber preference that named them is moved to Security and Systems, so no post or subscriber loses a topic.
-- The site has five major topics (ADR 2026-12-21-five-major-topics): Rust, Distributed, Systems, Performance, Security.

update documents
set metadata = jsonb_set(metadata, '{topic}', to_jsonb(case metadata->>'topic' when 'ctf' then 'infosec' else 'systems' end))
where metadata->>'topic' in ('ctf', 'compilers');

update subscribers
set topics = (
    select array_agg(distinct case topic when 'ctf' then 'infosec' when 'compilers' then 'systems' else topic end)
    from unnest(topics) as topic
)
where topics && array['ctf', 'compilers'];

delete from topics where key in ('ctf', 'compilers');
