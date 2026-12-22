## A model's proposal cannot add script or a load from another site
- Agent edits to a post (`docs.replace_text`, the block tools, proposals), composed blocks, visual layouts and review fixes are refused when they would add an active element, an event handler, a `javascript:` address, a picture or style from another site, or a block this site does not have. Why: injected instructions could otherwise run script in the editor or carry a draft out in an image address.
- Only what the change adds counts, so a post that already embeds something stays editable, and Undo still puts the owner's words back.
- The editor checks the composer's answer with the same rule (WASM `proposal_problems`) before previewing it.
- Not covered: the editor's plain-text actions (`text_only`), whose answers may be code; they are not checked.
