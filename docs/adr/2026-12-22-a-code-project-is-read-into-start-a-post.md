# A code project is read into Start a post as source files, and its snippets come from the files

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §34 W13: draft a post from a code project, with every snippet verbatim in the source. The approved Start a post
board offers "Or drop a file" on the material step.

## Decision
- Dropped files, folders and zips are read in the browser with the project import's rules (the same files are left out,
  and each group is counted). A source file is a piece with a `path`; a lone log or note is a paste.
- The server reads source files in batches of about 16,000 characters, four at a time, within the one request budget. A
  batch that cannot be read is named as a gap.
- A fact about a file holds whole lines found in that file (`domain::start_post::source_lines`); the stored quote is the
  file's own text, never the model's. A drafted section shows it in a fence with the path, and the model writes no code.

## Why
- The verbatim rule is then true by construction for snippets, and the existing trace rule covers the sentences.
- Batching by size keeps the calls few for small files; a summary per file would cost a call each.
- Not built: taking the draft's own code project as material and a file picker (no approved screen), diff fences and
  `steps` or `timeline` drafting, and the GitHub read (P5, needs the owner's token).
- The secret scrubber treats code like a paste, so a line such as `api_key=api_key` is masked too. It is shown under
  "Scrubbed first"; over-masking is the safer mistake.
