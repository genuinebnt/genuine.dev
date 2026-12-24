-- The assistant's change to a live post now goes into the post's pending changes (docs/AGENT-PLAN.md §39) instead of waiting in
-- `agent_staged_edits` as a card in the editor. The owner had allowed every edit in that table, so those the editor would still
-- have offered are put where new ones go, once. An edit whose words are no longer in the post exactly once was no longer offered
-- either. Additive: the old table keeps its rows and is not read any more.
do $$
declare
    edit record;
    pending text;
begin
    for edit in
        select s.quote, s.replacement, s.run_id, d.id as document_id
        from agent_staged_edits s
        join documents d on d.slug = s.slug
        where d.status <> 'draft' and s.created_at > now() - interval '14 days' and s.quote <> ''
        order by s.created_at
    loop
        select coalesce(w.body_markdown, d.body_markdown) into pending
        from documents d
        left join document_working_copies w on w.document_id = d.id and w.closed_at is null
        where d.id = edit.document_id;

        continue when length(pending) - length(replace(pending, edit.quote, '')) <> length(edit.quote);
        pending := replace(pending, edit.quote, edit.replacement);

        insert into document_working_copies as copy
            (document_id, base_version, title, summary, body_markdown, cover_image, metadata, source, run_id)
        select id, (extract(epoch from updated_at) * 1000000)::bigint::text, title, coalesce(summary, ''), pending,
               cover_image, metadata, 'agent', edit.run_id
        from documents where id = edit.document_id
        on conflict (document_id) do update set
            -- A copy that is open keeps the version, title and fields the owner gave it; a closed one starts again.
            base_version = case when copy.closed_at is null then copy.base_version else excluded.base_version end,
            title = case when copy.closed_at is null then copy.title else excluded.title end,
            summary = case when copy.closed_at is null then copy.summary else excluded.summary end,
            cover_image = case when copy.closed_at is null then copy.cover_image else excluded.cover_image end,
            metadata = case when copy.closed_at is null then copy.metadata else excluded.metadata end,
            body_markdown = excluded.body_markdown,
            source = excluded.source, run_id = excluded.run_id, writer = null,
            updated_at = now(), closed_at = null, closed_how = null;
    end loop;
end
$$;
