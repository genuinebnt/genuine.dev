## Accepted and rejected proposals are counted; Quality table (board A10)
- New table `ai_outcomes` and `POST/GET /api/admin/ai/outcomes`: every Accept, Reject and dismiss on a text-diff proposal (rewrites, Cut to N, review fixes shown as diffs, Edit with AI diffs) writes one row labelled with the proposal's own kind. It is fire and forget, so a decision never waits on it.
- Settings → AI → Quality: per kind, decisions in 30 days, accepted rate and a verdict against the plan's 30% bar (§47). Under ten decisions it says "too early". Cost per accepted proposal is not shown: calls are priced per feature, not per proposal kind.
- Not counted yet: proposals accepted through cards that are not text diffs (metadata card, inbox proposals, workflow proposals).
