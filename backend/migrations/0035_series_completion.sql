-- The ReaderPlus board's series completion card: what a reader can do once every part
-- is read, in the owner's one sentence ("You can now build a queue, …"). Empty means
-- the card says how long the series was and leaves the sentence out.
alter table series
    add column completion text not null default '';
