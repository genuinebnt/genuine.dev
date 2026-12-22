-- What a content backup did with the images (Settings → Backup): how many the library has, how many this run sent, and
-- how many the repository holds. The copy goes on after the writing is pushed, so it has its own end and its own error.
alter table content_backup_runs
    add column images_total int,
    add column images_new int,
    add column images_there int,
    add column images_done_at timestamptz,
    add column images_error text;
