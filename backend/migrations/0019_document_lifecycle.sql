-- The document lifecycle as columns: Draft → Scheduled(at) → Published(at)
-- (`domain::Lifecycle`). Until now a scheduled post was a draft carrying
-- `metadata.scheduled_for`, a string the database couldn't check or index.

alter table documents add column scheduled_at timestamptz;

update documents
   set status = 'scheduled',
       scheduled_at = (metadata->>'scheduled_for')::timestamptz
 where status = 'draft' and metadata ? 'scheduled_for';

update documents set metadata = metadata - 'scheduled_for' where metadata ? 'scheduled_for';

-- Published rows saved before the save path always dated them.
update documents set published_at = coalesce(updated_at, created_at)
 where status = 'published' and published_at is null;

alter table documents
    add constraint documents_status_check
        check (status in ('draft', 'scheduled', 'published')),
    add constraint documents_scheduled_at_check
        check ((status = 'scheduled') = (scheduled_at is not null)),
    add constraint documents_published_at_check
        check (status <> 'published' or published_at is not null);

-- The scheduler's due list.
create index documents_scheduled_idx on documents (scheduled_at) where status = 'scheduled';
