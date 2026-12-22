# The review before publishing names what nobody checked

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §34 W7 asks for one report before publishing. The publish dialog listed every finding, but the three checks that
need more than the text (opening the cited pages, comparing with the other posts, running the code) each ran from their own
card. A draft where none had run looked the same as one that passed them all.

## Decision
- The publish dialog has a "Not checked yet" group (`lib/editor/unchecked.ts`) and one button that does all three. What they
  find joins the groups above it. A page that could not be read stays listed there. It never blocks a publish.
- `docs.review` is the same report for the assistant: sources, other posts with both sentences, code, the rules of `docs.check`,
  and `not_checked`. Its answer carries sentences from other people's pages, so it counts as outside text.
- Two posts are also compared where one flatly says the opposite of the other ("never", "always", "the fastest"), not only
  where a figure differs. One side must be absolute, and 70% of the subject words must be shared.

## Why
- Silence about a gap reads as a pass. That is the mistake this feature exists to prevent.
- Rejected: running the three checks when the dialog opens. They fetch pages, cost model calls and take up to minutes.
- The comparison still asks the judge, and without a model says "check it"; the rules only pick the pairs.
