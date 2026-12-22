-- What was found on the web for a part before it was written: the pages read, the findings and their quotes. Null until it
-- has been looked into, so a job started before this column is researched from its next section on.
alter table drafting_parts add column if not exists research jsonb;
