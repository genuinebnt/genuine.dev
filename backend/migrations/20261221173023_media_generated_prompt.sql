-- Additive only: see docs/DEPLOY.md.
-- The prompt a picture was generated from (AGENT-PLAN §68 N15). A row with a prompt is labelled "generated" in the media
-- library; an uploaded file has none.
alter table media add column generated_prompt text;
