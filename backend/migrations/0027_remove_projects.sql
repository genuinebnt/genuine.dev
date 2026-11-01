-- allow-data-loss: the owner removed projects and the About page from the site (2026-11-01, ADR-052); their rows are deleted on purpose.
-- Projects are no longer part of the site: the Projects and About pages are gone and
-- `project` is no longer a document kind (`domain::Kind`).
--
-- Irreversible. Deletes every `documents` row with kind 'project' (drafts included),
-- and with it, through `on delete cascade`, those documents' tags links, comments,
-- revisions, reactions, embeddings, code blocks and outgoing wikilinks. Also deletes
-- the `about` page document, and drops the `projects` and `about` keys from the
-- site theme's page overrides, which `domain::theme::PAGE_KEYS` no longer accepts.
-- Page-view history for /projects and /about paths is analytics, not content, and
-- is kept.

delete from documents where kind = 'project';

delete from documents where kind = 'page' and slug = 'about';

update site_settings
set value = jsonb_set(value, '{page_overrides}', (value -> 'page_overrides') - 'projects' - 'about'),
    updated_at = now()
where key = 'site_theme' and value ? 'page_overrides';
