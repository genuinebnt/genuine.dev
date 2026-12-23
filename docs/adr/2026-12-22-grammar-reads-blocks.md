# The grammar checker reads a draft as passages, and keeps Harper

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the "a directive contributes nothing" part of ADR-084

## Context
The 42 sample posts, all correct, gave about 1,030 grammar and spelling issues: units (`10 ms`), British spelling, names,
terms of the trade, and rules that guess at grammar. The sentences inside `:::` blocks were never checked in the editor, and
in the assistant's check their settings, titles and fields were read as one broken sentence. The owner asked for the checker to work with
the directives, and to replace or fork Harper if that is what it takes.

## Decision
- `render::passages` takes a draft apart with the parsers that render it: a paragraph, a heading, a table cell, a block's title,
  one field of a `name | what it is` line. Code, formulas, settings and data are left out or become a stand-in noun. Each
  passage keeps where it stands in the Markdown. `DirectiveSpec::body_words` says how a block's body is read; it has no
  catch-all, so a new kind of block must answer.
- The assistant reads the whole draft this way (`check_markdown`); the editor reads each `:::` node this way through the
  renderer's WASM and the text around it from its own document.
- What Harper reports is held against technical English before it is shown: `grammar/vocabulary.rs` (word forms, a list of
  terms), `grammar/rules.rs` (rules that misfire, left out with the reason), `grammar/place.rs` (where the words stand).
- The editor paints issues inside a drawn block with the CSS Custom Highlight API and rewrites the block's source on a fix.

## Why
- Harper stays: it is local, fast and in Rust, its rules can be switched one by one, and all the noise came from what it was given and
  from general rules. On planted grammar mistakes it finds about half, as much as a rule checker of its kind can.
- No fork: every correction sits on its public API, so upgrades stay a version bump.
- Two corpora hold the balance: `tests/grammar_corpus/technical.txt` must stay clean, `mistakes.txt` must stay found.
- Painted ranges, not elements: React and the reader's scripts own a drawn block's DOM. A browser without the API shows no
  marks in blocks, and then they are not checked either, so the count never names something unseen. Words folded away (a
  closed `:::details`, another tab) are marked on the label that opens them.
- Rejected: hiding issues near a `:::` (hides real mistakes), a second dictionary such as cspell's (covered few of the words).
