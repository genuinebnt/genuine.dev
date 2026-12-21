## A block's own AI menu from the registry (board A5, N14)

- `backend/crates/render/src/catalogue/ai_actions.rs` derives what the assistant can do to each directive from its registry entry (improve inside, add a part per child directive, reorder parts, turn into, fix arguments, explain) and exports it as `aiActions` in `directives.generated.json`; a test fails if a content directive lacks explain, turn into or fix arguments. A directive added to the registry has its menu with nothing else edited.
- The Block tab shows "✦ AI on this block" for a selected directive (`BlockAiMenu`, wording in `lib/editor/blockMenu.ts`): rewrites go through the composer as a diff, Explain attaches the block to the assistant panel, Turn into jumps to the conversion field.
- Not built: the same entries on `/ai` inside the block (a directive block is an atom, there is no line inside it), and image generation (N15, off by default, separate change).
