-- Copies of the public pages may be kept near the readers (docs/EDGE-COPIES.md), and have to go the moment something in them
-- changes. The notice comes from the tables and not from the code that writes them, so it covers the admin, the assistant, the
-- scheduler and whatever writes next. Postgres delivers it when the transaction commits, and equal notices of one transaction
-- as one.
create function announce_public_change() returns trigger language plpgsql as $$
begin
    perform pg_notify('public_changes', '');
    return null;
end
$$;

-- A draft is on no page: autosaving one says nothing.
create trigger documents_announce_new
    after insert on documents
    for each row when (new.status <> 'draft') execute function announce_public_change();
create trigger documents_announce_changed
    after update on documents
    for each row when (old.status <> 'draft' or new.status <> 'draft') execute function announce_public_change();
create trigger documents_announce_gone
    after delete on documents
    for each row when (old.status <> 'draft') execute function announce_public_change();

-- Saving a draft writes its tags again too, so a tag says so only when it is on something published.
create function announce_public_tagging() returns trigger language plpgsql as $$
begin
    if exists (select 1 from documents where id = coalesce(new.document_id, old.document_id) and status <> 'draft') then
        perform pg_notify('public_changes', '');
    end if;
    return null;
end
$$;
create trigger document_tags_announce
    after insert or update or delete on document_tags
    for each row execute function announce_public_tagging();
create trigger tags_announce
    after update on tags
    for each row when (old.* is distinct from new.*) execute function announce_public_change();

-- A note waiting for the owner's yes is on no page either.
create trigger guestbook_notes_announce_new
    after insert on guestbook_notes
    for each row when (new.approved_at is not null) execute function announce_public_change();
create trigger guestbook_notes_announce_changed
    after update on guestbook_notes
    for each row when (old.approved_at is not null or new.approved_at is not null) execute function announce_public_change();
create trigger guestbook_notes_announce_gone
    after delete on guestbook_notes
    for each row when (old.approved_at is not null) execute function announce_public_change();

-- Everything in these is on a page, or decides how pages look. A finished deployment is among them: a page names the script
-- files of the build that made it.
do $$
declare
    named text;
begin
    foreach named in array array[
        'series', 'topics', 'tag_descriptions', 'tag_aliases', 'glossary_terms', 'redirects', 'site_settings',
        'document_changes', 'digest_issues', 'digest_note', 'deploys'
    ] loop
        execute format(
            'create trigger %I after insert or update or delete on %I for each row execute function announce_public_change()',
            named || '_announce', named
        );
    end loop;
end
$$;
