-- A proposal says what it changes in `target`, a word that also fits an app with no posts, so the store the agent crates share
-- can use this table (docs/AGENT-PLAN.md §71.1). Additive: `slug` stays and both are kept the same, so the version of the app
-- that runs while this one is deployed, or one put back after it, still finds what it reads.
alter table agent_proposals add column target text;
update agent_proposals set target = slug where target is null;

create function agent_proposal_names_its_target() returns trigger language plpgsql as $$
begin
    new.target := coalesce(new.target, new.slug);
    new.slug := coalesce(new.slug, new.target);
    return new;
end
$$;

create trigger agent_proposals_target
    before insert on agent_proposals
    for each row execute function agent_proposal_names_its_target();

alter table agent_proposals alter column target set not null;
create index agent_proposals_target_idx on agent_proposals (target, created_at desc);
