-- Where a proposed memory came from, in words: a quote of the owner's own message or post, shown under the note so each
-- proposal can be approved knowing why it was made. Additive and nullable; notes made by hand or by the assistant's
-- Remember tool have none.
alter table agent_memories add column origin text;
