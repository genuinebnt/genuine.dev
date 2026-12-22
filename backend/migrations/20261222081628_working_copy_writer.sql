-- Additive only: see docs/DEPLOY.md.
--
-- Which open editor last wrote the pending changes. An editor writes over a copy only when it is the one it last read
-- (`updated_at`) or wrote itself: the answer to a write can be lost on the way, and its next one must still go through.
alter table document_working_copies add column writer uuid;
