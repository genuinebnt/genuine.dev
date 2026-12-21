-- Additive only: see docs/DEPLOY.md.
--
-- The claims each document makes (render::claims), rewritten on every save like document_links. It is derived
-- data: the check "does this draft contradict my other posts" reads the other posts' claims from here instead of
-- re-extracting every body. Drafts are indexed too; readers join documents and keep the published ones, so a
-- scheduled publish or an unpublish needs no hook of its own.
create table document_claims (
    document_id uuid not null references documents(id) on delete cascade,
    claim_id    text not null,
    kind        text not null,
    claim_text  text not null,
    figures     text[] not null default '{}',
    cited       text[] not null default '{}',
    paragraph   int  not null,
    line        int  not null,
    primary key (document_id, claim_id)
);
