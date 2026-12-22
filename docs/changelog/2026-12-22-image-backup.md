## Backups can hold the images themselves

- **Settings → Backup → Images**: a switch copies every upload to `images/` in the backup repository after the writing is pushed. Only files the repository lacks are sent (names are never reused), 20 to a commit, a second apart, and at most 400 a run because GitHub limits uploads by the hour; the next run carries on. Off until switched on.
- The page says how the last copy went: how many were new, how many of all are there, or why it failed. A scheduled copy that fails raises a notification like a failed backup does.
- Import brings back images the backup lists and this server lacks, with their resized copies, and leaves out what is in the Trash.
- **Download everything** has two buttons, with and without images. The zip is written as it is sent, so its size does not matter to the server's memory.
- The board's list of files over GitHub's 100 MB limit was not built: an upload is at most 5 MB.
