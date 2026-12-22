## The recorded run in the editor: slash and Insert menus, picker, live preview
- `/` and Insert → "Recorded run" open a picker of the runs exported with "Export for a post" (newest 30, each with what was asked, its step count and date). Picking one writes its `:::trace` block at the cursor, captioned with the question. The block shows the live player in the visual editor, the same as on the site. New `GET /api/admin/agent/snapshots` lists the copies.
- The menu no longer offers the registry's example (a hash of zeros that could never load); the registry still carries it as the directive's documented example.
- A name no recording has says so in the block and says how to get one, instead of "could not be loaded".
- The block's own assistant menu drops "Improve what is inside" for a block with no body (a recorded run, a section label): the rule reads the directive's example, not a list. Board A13 gains the picker section.
