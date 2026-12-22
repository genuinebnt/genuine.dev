-- Which of the assistant's agents a model call was made for, so its spend can be set beside what the owner accepted from it
-- (docs/AGENT-PLAN.md §35, §47). Null for calls no agent made, and for calls logged before this column existed.
alter table ai_calls add column agent text;
