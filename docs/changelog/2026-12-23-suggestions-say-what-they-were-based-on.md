## A suggestion says what it was based on
- When the assistant has read words the owner did not write (a page, a comment, a file, an imported draft), the suggestion says so before it is accepted: "Based partly on words you didn't write: 1 page, 1 comment". Pressing the line names each one, with a link or the comment's own words. A suggestion made from the owner's own posts looks as before.
- The inbox says it in the row ("read postgresql.org and 1 comment", or "from your own words"), and "Read it finished" says it for all the changes together.
- It is read from the run's own log, up to the moment the suggestion was made, so the model can't leave a source out. A log that was already deleted by age says so instead of looking clean (ADR 2026-12-23-read-what-a-suggestion-was-based-on).
- The attack tests now also check that every action held for the owner names a source.
