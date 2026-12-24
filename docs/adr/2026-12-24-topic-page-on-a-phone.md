# A topic's page on a phone

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (extends 2026-12-23-phone-site-pages)

## Context
Every public page had a phone part except one topic. Its desktop page came out stacked: a table of five numbers before anything to read,
small rows, and a graph too small to touch. The owner asked for drawings first and approved them ("Build both", 2026-12-24).

## Decision
- `TopicPhone` stands before `TopicView` in the page, as on every other public page, and is made of the shared phone parts only:
  `PickDeck`, `SeriesCard`, `PostRow`, `TopicStack`. What is its own is in `_phone-topic.scss`.
- What it leaves out (the numbers, Most read, the neighbourhood, posts by year) is on the desktop's page. Most read has a page in Articles.
- Start here opens at the first post the reader has not finished, and its button says what will happen: Start here, Go on, Read, Read again.
- Follow leads to `/follow`, which has the topic's email and feeds.

## Why
- **A page of the Articles pager** for each topic, one swipe apart, would put four or more tabs before "All articles".
- **Opening the first row of Other topics**, as Topics does, would put another topic's posts on this topic's page.
