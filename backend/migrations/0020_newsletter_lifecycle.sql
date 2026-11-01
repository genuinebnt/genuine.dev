-- Newsletter lifecycle (docs/BLOG-PAGES-PLAN.md §2e): a confirmation link lives 24
-- hours, and unsubscribing deletes the row. The Errors/States board promises "off
-- the list", so the address must not linger behind a status flag.
alter table subscribers
    add column token_expires_at timestamptz not null default now() + interval '24 hours';

delete from subscribers where status = 'unsubscribed';
