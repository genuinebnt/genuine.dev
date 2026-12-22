## Editor: Document tab sections and the References panel

- Every section of the Document tab was drawn as a two-column card, so headers sat under their own controls: the AI tab's folded result shared the class `ed-fold` with the sections. It is now `ed-res-fold`.
- "Find in draft" sits at the end of the References header, as on the EditorAssist board.
- "Find in draft" no longer reads markup: a drawing's `xmlns` address was offered as a source. SVG, style, script and comments are skipped, and tags are read only for an HTML link's address.
