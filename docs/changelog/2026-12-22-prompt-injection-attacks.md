## The assistant is attacked with hidden instructions, and seven ways in are closed
- `tests/assistant_injection.rs`: ten tests with a model that obeys every order it reads, in the most trusting settings. Before this change a stranger's order was carried out without the owner's yes when it came in through an attached file or post, an earlier answer, a past conversation, an imported draft, what set a routine off, six admin reads or invisible characters. Now each one waits for the owner or is never read.
- A run begins marked when its background, its earlier turns or its trigger hold outside text; the mark is kept in `agent_thread_turns.outside_text` (migration `20261222183513`).
- Not saying where text came from now counts as outside: `context_outside`, `outside` on browser tools' answers, and every admin read not on the list of the owner's own data.
- Imported drafts, and drafts written in the background from web pages, are marked until they are published. The parts a marked draft is split into keep the mark.
- A marked run that wants to reach outside shows the owner a card with what would leave, where it was refused before. `drafting.suggest` asks too, since it steers a piece being written.
- Proposed blocks do not fetch pictures from other sites before they are accepted, and links in answers show their address on hover.
- The pull request template and CLAUDE.md ask the threat questions for a new tool. See ADR 2026-12-22-outside-text-marks-the-run.
