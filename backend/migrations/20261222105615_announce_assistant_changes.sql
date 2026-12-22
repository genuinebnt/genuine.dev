-- Open admin pages are told what the assistant changed, so they read it again without a reload. Every change the assistant
-- makes, and every undo or redo of one, is a row of the action journal, so one trigger there covers every tool there is or
-- will be. Postgres delivers the notice only when the writing transaction commits, so a page that reads at once sees the change.
create function announce_assistant_change() returns trigger language plpgsql as $$
begin
    perform pg_notify(
        'assistant_changes',
        -- A notice is capped at 8000 bytes; only an unusually long list of tags could come near it.
        json_build_object('tool', new.tool, 'kind', new.target_kind, 'id', left(new.target_id, 500))::text
    );
    return null;
end
$$;

create trigger action_journal_announce
    after insert on action_journal
    for each row execute function announce_assistant_change();

-- A proposal left in the inbox (by a routine or an outside client) and its answer change what the inbox shows.
create function announce_assistant_proposal() returns trigger language plpgsql as $$
begin
    perform pg_notify(
        'assistant_changes',
        json_build_object('tool', 'inbox.proposal', 'kind', 'proposal', 'id', new.slug)::text
    );
    return null;
end
$$;

create trigger agent_proposals_announce
    after insert or update of state on agent_proposals
    for each row execute function announce_assistant_proposal();
