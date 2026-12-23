## What and why

## Verification

## A new or changed `:::` directive (delete this section otherwise)
- [ ] Registry entry complete (`render::catalogue::DIRECTIVES`), including fallback and a11y
- [ ] Renderer function, named by the entry
- [ ] Board section approved
- [ ] Parity case
- [ ] Codec round-trip test
- [ ] `just agent-evals directives` passes

## A new or changed assistant tool, outside server or source of text (delete this section otherwise)
- [ ] The questions in `docs/AGENT-THREATS.md` are answered
- [ ] It returns `ToolOutput::outside` when its answer can hold words the owner did not write
- [ ] `cargo test --test assistant_injection` passes, and a new entry in `ALONE` is there on purpose

## A new or changed control in the editor or the assistant (delete this section otherwise)
- [ ] Its action is registered in `frontend/lib/actions/`, with a tier, a schema and `enabled`
- [ ] The control, its shortcut and ⌘K run that action, not code of their own
