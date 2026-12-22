## The owner's pages work with a finger

- Library: the notes above the list fold into one line, the chips filter by status instead of repeating the tabs, "changed since" waits behind a filter button, and the suggestion follows the rows. The rows start on the first screen.
- Settings: rows of Home, Navigation and Featured are dragged by their handle with a finger, pen or mouse (`hooks/useSortable.ts`). The browser's own drag and drop, which they used, does not exist on touch. The row follows the finger, the others move aside, the page scrolls at its edges, and Escape puts the row back.
- Calendar: the month comes first and the figures about it last. The feed panel stays inside the window. A busy day lists five posts and "Show N more". Quick add no longer brings the keyboard up at once, and texts about dragging show only where dragging works.
- Analytics: a tap or a sideways drag picks a day in the visitors chart, or an hour in the grid of when people read, and it is written above the chart instead of over the panel's heading. With a mouse the label stays inside the chart.
- Tables of Analytics, Server and Extend fit a phone: a row says what it is over its whole width, with its figures and bar under it. They used to be cut in the middle of a column.
- A row of Top content opens the post's own figures again. It looked for `/posts/…`, and posts have lived at `/writing/…` for a while, so the panel could not be reached.
- The contents sheet of a post has "Edit" for the owner; the header's button has no room on a phone. Its tools are two rows of four, so none hides past the edge.
