-- A subscriber can narrow the newsletter to one topic from the "<Topic> posts only"
-- link in every new-post email. Null means every post, which is what all existing
-- subscribers keep.
alter table subscribers add column topics text[];
