## Zen keeps the words in the middle of the page
- Posts stood 144px left of the middle in zen, because the page kept a column for side notes even when a post had none. The words are now centred at every width, with the docked assistant open or closed.
- Side notes hang in the right margin when the page has one wide enough (`marginHoldsNotes`); otherwise they stay at the end of the post. The old check measured the column, not the margin, and could push a note past the window's edge with the Wide setting.
- Wiki pages kept both side panels in zen; they go now, as on a post.
- Zen's bar, in the reader and the editor, is centred over the page instead of the window when the assistant is docked.
- The layout check opens zen on a post, a wiki page and the editor, also beside the docked assistant, and fails when the words or the bar are off the middle.
