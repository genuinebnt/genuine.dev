## Undo is saved together with the change, everywhere

- What the assistant does to images, the Trash, the guestbook, saved views, sample content, reopened review links, restored revisions and its own memory now writes its line in "What the assistant changed" in the same transaction as the change. Either both are there or neither, so there is no change without an Undo (AGENT-PLAN §56).
- The last writes that saved first and recorded after are gone, with the code that did it. Test mails, backups and GitHub syncs still record afterwards: they act outside the database, so there is no transaction to share.
