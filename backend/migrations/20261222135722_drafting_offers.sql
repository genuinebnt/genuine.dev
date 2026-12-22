-- A drafting job can now start as an offer made in a chat: the idea and the readers the assistant guessed, waiting for the
-- owner's choices before there is a plan. `run_id` is the chat run that offered it, so its card shows under that answer.
alter table drafting_jobs add column run_id uuid;
alter table drafting_jobs drop constraint drafting_jobs_state_check;
alter table drafting_jobs add constraint drafting_jobs_state_check
    check (state in ('asking', 'planned', 'writing', 'paused', 'stopped', 'done'));
create index if not exists drafting_jobs_by_run on drafting_jobs (run_id) where run_id is not null;
