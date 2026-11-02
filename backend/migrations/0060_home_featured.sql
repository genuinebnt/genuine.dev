-- Home's featured articles become an ordered list the owner arranges (first = the lead card),
-- instead of the unordered `metadata.featured` pin. Seeded from the existing pins, newest first,
-- which is the order Home showed them in. The old metadata key is left in place and no longer read.
insert into site_settings (key, value)
select 'home_featured',
       jsonb_build_object('slugs', coalesce(jsonb_agg(slug order by published_at desc nulls last), '[]'::jsonb))
from documents
where kind = 'post' and status = 'published' and metadata->>'featured' = 'true'
on conflict (key) do nothing;
