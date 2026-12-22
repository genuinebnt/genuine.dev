# Publishing leaves link suggestions

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §34 W5 asks for wikilink suggestions in the inbox, not only in the editor, and the board's Inbox row "links · published post · Stage in editor" had no producer: the inbox listed waiting tool calls and proposals left by routines and outside clients.

## Decision
- A new event consumer, `agent.publish_links` (`infra/agent/publish_links.rs`), reads `post.published`. For a page published within the last day it proposes to make a wikilink where the new page names another published page without linking it, and where another names the new one (three of each at most).
- A page is known by its title and, when the title leads with two to four words before a comma, colon or dash, by those words (`domain::link_suggestion`). Only paragraph text with no link or code mark counts. No model is called.
- Each suggestion is an ordinary stored `replace_text` proposal from a new source, `publishing` (the check constraint is widened), so accepting it stages the edit in the editor and nothing published changes by itself. A suggestion waiting or turned down for the same post and target is not left again.
- Settings > AI > Suggestions in the inbox has a third switch, "When you publish" (on by default; the cap applies).

## Why
The stored proposal already has the inbox row, the out-of-date check, staging and Undo, so a second kind of suggestion would have needed all four again. A source of its own, rather than reusing `background`, lets the owner switch it off without switching off routines and lets the row say where it came from. Rejected: asking a model on every publish (cost for what a text match finds); one-word lead terms ("Traits, generics and trait objects" would link every "traits"); handling every unread event on a first start (a month of publishes at once).
