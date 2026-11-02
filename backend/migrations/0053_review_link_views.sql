-- How many times reviewers opened a link, so the owner sees whether it was read.
-- Additive: existing links start at zero.
alter table review_links add column views bigint not null default 0;
