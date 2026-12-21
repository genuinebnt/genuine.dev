## Check against my other posts
- `render::claims::compare` finds sentences of two posts that share a subject and give a different figure in the same unit (sizes and durations in a base unit, bare counts never). Eval set `contradiction_eval` (15 pairs).
- `POST /admin/claims/compare` reads the claim index, weighs at most eight pairs and, with a model, asks a judge that must quote the disagreeing words from both sentences (a quote not in its sentence downgrades the pair to "possible"). Without a model every pair is "possible".
- AI tab: "Check against my other posts" card shows both sentences with the post's title, Go to and Open that post; Checks and the review report carry a note per pair. Nothing is edited.
- Not done: inbox chips for contradictions and links (the inbox lists waiting agent tool calls; needs a background post-publish producer), embeddings for claims with no figure.
