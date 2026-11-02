-- Marks the demo rows the seed writes into tables that real readers also fill (ADR-067).
--
-- Production carries the demo seed for now, so the dashboards look like the
-- boards before there is traffic. The fabricated rows sit beside real page
-- views, comments and likes; `is_demo` keeps them apart, so a later switch can
-- hide them, or a report can leave them out, without deleting anything.
alter table page_views             add column is_demo boolean not null default false;
alter table request_logs           add column is_demo boolean not null default false;
alter table notifications          add column is_demo boolean not null default false;
alter table comments               add column is_demo boolean not null default false;
alter table reactions              add column is_demo boolean not null default false;
alter table discover_question_asks add column is_demo boolean not null default false;

-- The dev-only analytics seed used visitor ids starting `seedv`. Tag those rows
-- and record the batch, so the seed does not add a second copy to a dev database.
update page_views set is_demo = true where visitor_hash like 'seedv%';
insert into seeded_items (key)
select 'demo:analytics'
where exists (select 1 from page_views where visitor_hash like 'seedv%')
on conflict (key) do nothing;
