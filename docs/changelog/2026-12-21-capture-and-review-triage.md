## Quick capture and review-link triage (board A7)
- Quick capture (X7): ⌘⇧N / Ctrl⇧N / Alt⇧N anywhere in the admin opens a dialog that files text or a link as an idea; `lib/capture.ts` pulls out `#tags`, bare links and a topic guess so the note lands filed. No new route: it uses the existing idea create call.
- Review-link triage (X1): a link's comments can be read Newest, By passage (each comment matched to the draft section whose text it quotes) or By reviewer, with a "N comments from M reviewers" header. Grouping is deterministic (`lib/admin/reviewTriage.ts`), no model call.
- Not built: clustering and idea garden filing, phone share sheet, "Start a post from it", By theme, draft replies, conflict detection, reader feedback insights (X3).
