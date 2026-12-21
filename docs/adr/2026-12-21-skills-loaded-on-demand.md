# Skills are listed by name and loaded on demand

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §3 wants the owner's rules (voice, how to review a post) available to the assistant without paying for them in every
prompt. The contract format already accepted skills (`agent-spec::Skill`, `include.skills`, a lint at start-up), but the host
shipped none and nothing read them: `Domain::skills_for` had no caller.

## Decision
Built-in contracts are loaded with `DomainContract::load` over the files compiled into the binary, so a contract can include
`.md` skill files. The `skills` domain holds `voice.md` and `editor-review.md` and one tool, `skills.load` (T0, read, owner only).
`agent_runtime::shelf::SkillShelf` holds the skills an audience may load; the roster stocks it after the contracts are assembled and
adds one prompt block that lists each name and description, sorted. `skills.load(name)` returns the body and its version, and an
unknown name answers with the names that exist. Visitors get no skills and no mention of them. The tool is named `skills.load`, not
`load_skill`, to keep the `group.name` rule every tool follows.

## Why
Listing names costs a few lines; the body is read only when a task fits, which keeps the stable prompt prefix small and cached.
A shelf filled after assembly avoids a cycle (the tool is built before the contracts that hold the skills). Skills as files in the
binary keep them reviewed like code, and `scripts/check-skills.py` checks their front matter, Verification section and links
before a build. Rejected: inlining the bodies in `domain.json` (escaped Markdown nobody can review) and a database table of skills
(that is the custom-skills item, P4, with its own preview and accept flow).
