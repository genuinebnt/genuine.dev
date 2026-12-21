## Claim index: what each post claims is stored, ready to compare
- New table `document_claims` (additive migration): every save rewrites the document's claims (`replace_claims`); reads join `documents` and keep published ones. Why: the contradiction check reads other posts' claims instead of re-parsing every body.
- `RENDERER_VERSION` 20 so the startup re-render fills the index for existing posts; seed and content import write it too.
- `ClaimKind::as_str` / `from_name` give the stored names. ADR `2026-12-21-claim-index`.
- Not done here: the comparison itself (next PR).
