## The editor runs on one action registry, and the assistant can move around it (§31)
- The formatting strip, block controls, panels, tabs, find, outline, metadata fields, workspace shortcuts and ⌘K editor commands now run actions from `frontend/lib/actions`; the `editor-command`, `editor-insert` and `editor-link` window events are deleted.
- The assistant gains `ui.set_view`, `ui.open_panel`, `ui.close_panels`, `ui.set_preview`, `ui.go_to_heading` and `ui.find`, and (with an Undo toast) `ui.set_typewriter`, `ui.set_grammar` and `ui.move_view`. `ui.snapshot` now reports the editor's view, panels, cursor block and outline.
- The `ui` contract is generated from the actions (`UPDATE_GENERATED=1 npx vitest run lib/actions`), so a tool and its action cannot drift.
- Publish, unpublish, save and draft edits have no browser tool; draft edits stay with the journaled `docs.*` tools.
- ⌘D and ⌥↑/⌥↓ on a block run the same actions as the buttons, and the publish dialog writes metadata through the field actions. `ui.snapshot` also lists the open tabs and the assistant's available tools.
- Undo run: the first time a run saves a draft that had no revision, the text it started from is kept, so it can be restored.
- A backend test lists every publish-class tool and every `settings.*` tool: the first always wait for the owner, and no browser-bound tool can edit a draft or publish.
- ESLint fails an editor control that changes the layout, formatting or whole blocks without going through an action.
- Find, the Outline's jumps and purpose lines, and the block buttons run through the actions too; ⌘S, Update, Publish changes and Retry are one `editor.save`, which asks before it publishes pending changes.
