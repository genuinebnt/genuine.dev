## AI calls that asked for the same thing again are gone

- A saved page is indexed for search by meaning two minutes after its last save, and only the parts whose words changed are sent (a new job, "Index saved pages for search by meaning"). Before, every autosave of a draft, each pause of 2.5 seconds, sent the whole draft to the provider again. Changing a title, a tag or the status sends nothing.
- "Reindex changed only" keeps the vectors of unchanged parts too; "Reindex everything" still builds all of them anew.
- A provider's used up day is not asked again five times per group of pages: the run ends at the first refusal. The background jobs then wait five minutes, and twice as long each time up to two hours, instead of asking every minute.
- A page saved while its older text was being embedded no longer ends up with the older text's index: a write is for the version that was read, or it is not made. This replaces the lock per document.
- A suggestion card's wording that broke the number rule was asked for again with every hourly look, for as long as the card was there. What came of it is now remembered, and a card whose numbers change every hour is worded once a day at most.
- A page whose answer could not be read for glossary terms is tried three times, not every six hours for good; running into the rate limit is not held against the page.
- With no key for search by meaning, saving a page no longer writes a "Re-embedding failed" notification. One that fails is told at the third failure in a row.
