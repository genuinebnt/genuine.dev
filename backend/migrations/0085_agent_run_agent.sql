-- Which agent an owner's run is, so a restart carries it on as that agent and not as the default (docs/AGENT-PLAN.md §66).
-- Additive: one nullable column; null means the audience's default agent, which is every run from before this migration.

alter table agent_runs add column agent text;
