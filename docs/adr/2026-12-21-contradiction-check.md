# A draft is compared with other posts by shared subject and a different figure, then judged on quoted words

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §34 W5 wants "you said X in the cache post; here you say not-X", with both quotes shown, because a judge errs both
ways. The plan sketches embeddings for finding the nearest claims; the claim index (ADR `2026-12-21-claim-index`) holds
only sentences and figures.

## Decision
- Candidates come from rules (`render::claims::compare`): two claims share at least three subject words and half of the
  shorter one's, and give figures in the same unit with no figure in common. Sizes and durations are compared in a base
  unit (`2 GB` equals `2000 MB`); bare counts are never compared. Since 2026-12-22 a figure in common no longer clears two
  sentences that are word for word the same apart from their numbers.
- `POST /admin/claims/compare` takes the draft and its own slug, reads other *published* documents' claims from the index,
  weighs at most eight pairs and returns them. With a model, a judge sees only the two sentences and answers
  contradicts / consistent / unrelated with a quote from each; a "contradicts" whose quotes are not in their own sentences
  is downgraded to "possible". Without a model every pair is "possible", and the card says so. Nothing edits a post.
- A pair is called "disagrees" only with quotes from both sentences; "consistent" pairs are dropped.
- An eval set (`tests/contradiction_eval.rs`, 16 pairs) fixes what the finder must flag and must leave alone.

## Why
Embeddings would add a provider, a cost per post and a vector column for a corpus of a few hundred sentences; shared
words plus a differing figure finds the cases a reader would act on, and is deterministic and testable. The finder is
generous by design because the judge and the author decide. Not done: embedding-based nearest claims (for claims with no
figure), and the judge's accuracy on a real model, which needs an owner key.
