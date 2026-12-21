# Recipe changes are an owner setting that stores only the difference

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §68 N4 says "you can edit a recipe". The six recipes are data in the editor, shipped with the code, so an edit cannot rewrite them.

## Decision
- The owner's edits are one site blob, `post_recipes`, read by `GET /admin/post-recipes` and written by `PUT /admin/post-recipes` (`domain::post_recipes`, validated: a known kind, two to ten headings, up to six extra needs, each 1 to 60 characters).
- It stores only the difference per kind: replacement outline headings (empty means the shipped ones) and extra needs. The editor lays it over the shipped recipes (`lib/editor/startPost/recipeChanges.ts`).
- An extra need is measured by a heading rule (a heading that says it), so the done meter still measures instead of guessing. Editing the rules themselves is not offered.

## Why
Storing the difference lets a recipe the owner never touched follow later changes to the shipped one. A closed rule set keeps every need deterministic. Rejected: copying whole recipes into settings (they would stop following the code) and a free-form rule editor (no board, and it invites rules that cannot be checked).
