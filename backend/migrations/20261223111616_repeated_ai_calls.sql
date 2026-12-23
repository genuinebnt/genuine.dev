-- Background work that asked the model for the same thing again and again. Additive only: see docs/DEPLOY.md.

-- How often in a row a page's words could not be read for glossary terms, so it is given up on until they change.
alter table glossary_scans add column attempts smallint not null default 0;

-- When a card was last sent to be reworded, whatever came of it: its facts can change every hour, its wording need not.
alter table insights add column phrased_at timestamptz;
