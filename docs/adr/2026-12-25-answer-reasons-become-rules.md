# Reasons for a rating become rules in our own words

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: none

## Context
The owner wanted to teach the assistant what they like without typing (board `ReplyRateSearch.html`). A thumb says that something was
good or not, never what, and rewarding answers for being liked is known to make assistants agreeable instead of right.

## Decision
- A rating is kept beside its turn in `agent_answer_ratings`: up or down, and one reason. "This was wrong" is not in it; it stays the
  mark on the turn (`flagged_at`), which test cases and `is:wrong` read.
- Every other reason stands for one of six rules whose sentences are in `answer_ratings.rs`. A rule is a memory: approved, pinned, for
  every conversation. `agent_answer_rules` says which memory holds which rule, so one the owner reworded is still that rule.
- A rule is made when the owner presses "Do this from now on", or accepts it after the same rule was behind three answers in 30 days
  over at least two conversations. Versions of one question count once and the opposite reason takes one away.
- Making a rule puts its opposite in the Trash. Refusing one is final, unless undone.

## Why
- Memories rather than the style sheet: the sheet is also read when posts are written, and "Keep answers short" would shorten posts.
- Fixed sentences rather than a model that sums up what was liked: it costs nothing, cannot carry words from outside out of an answer,
  and can only be about form, never about agreeing.
- A bare thumb changes nothing, and the screen says no more than "Noted on this answer".
- The rating is no tool of the assistant, so it cannot rate itself.

## Consequences
- At most four rules hold at once (length, words, drawings, examples), about a hundred tokens in every run.
- A conversation that leaves memories out leaves these out too.
- After a restore the notes have new ids; a rule is found again by its sentence, so one that was reworded is not.
