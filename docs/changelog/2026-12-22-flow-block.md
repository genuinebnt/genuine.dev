## Drawings keep their recipe

- `:::flow "Caption"` draws boxes and arrows from a short list, one to a line. The post stores the list instead of the finished picture, so a later change is one line (ADR 2026-12-22-drawings-keep-their-recipe).
- A drawing too wide for a phone gets a second layout that runs down, shown where the column is narrow, so it is no longer cut off. The larger view, the drawn-in entrance and the "Figure 3" previews use the layout that is showing.
- "Add a diagram for it" and the assistant's `docs.insert_diagram` insert a `:::flow`; `docs.animate_diagram` can animate one. Drawings already in posts stay as they are.
- Feeds and print get the arrows as a list in words.
