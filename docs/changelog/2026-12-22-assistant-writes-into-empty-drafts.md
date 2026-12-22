## The assistant can write into an empty draft

- New tool `docs.append_text` adds text to the end of a draft, or writes its first text. Every other write tool needs existing words to anchor to, so the assistant could put nothing into a new draft. It asks first, is journaled for Undo and Redo, and refuses live posts, script and broken blocks.
- "Continue writing" on an empty draft now asks the assistant for the opening instead of answering "Nothing to continue yet".
- When the assistant makes a draft for a new, unsaved post with nothing written in it, the editor moves to that draft.
- Assistant edits to a draft with no summary no longer fail with "summary: invalid type: null": the save request now sends an empty summary.
