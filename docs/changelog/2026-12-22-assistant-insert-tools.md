## Assistant: add a block, a diagram or its animation to a draft
- New tools `docs.insert_block`, `docs.insert_diagram` and `docs.animate_diagram`: the model gives data and the server writes the Markdown and SVG, so a block cannot be malformed; each asks first, is journaled and has Undo (AGENT-PLAN §34 W9, W14, W15).
- Fixed: a repeated tool call whose new text contains the old one (a wrap, or text added after a block) now reports "already done" instead of applying twice.
