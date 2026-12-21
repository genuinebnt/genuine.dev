-- A finding can hand the assistant a drafted question as its next step (docs/AGENT-PLAN.md §38: prepared actions).
-- Additive: two nullable columns; rows written before it simply have none.
alter table insights
    add column ask_label  text,
    add column ask_prompt text;

create index insights_by_subject on insights (subject_kind, subject_id);
