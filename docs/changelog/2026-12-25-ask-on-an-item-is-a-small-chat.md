## Ask on an item is a small chat

- **One box for every item.** Ask on a paragraph, a drawing, a chart, code, a table, a picture or any `:::` block opens the same box under it (`frontend/components/editor/talk/`). Before, a drawing, a rewrite, "Suggest", a composed block and a picture each had a card of its own, with other buttons on each.
- **You can go on improving an answer.** Every answer is a version (Yours, 1, 2, 3). The field under it asks about the version you look at, with what was said before. A question gets an answer in words and makes no version.
- **Every version can be compared and gone back to**, also after one was kept: Keep, Go back to yours, Discard and Undo. On a computer Compare puts two of them beside each other; on a phone you step through them.
- **Nothing gets lost.** What was asked and every version are stored with the post (`document_item_talks`). An item with an undecided version says so when its box is closed, and the bar above the page counts them ("2 ready"). An item is found again after edits, a move, an undo or a reload.
- **The quick actions moved into the box**: Three versions with Mix, the rewrites, the code actions, Make a block, tools, and the ticks on a drawing's changes. So did what the checks, `/ai`, "Turn into" with the assistant, the visual pass and the error decoder ask for.
- **The talk stays on the item.** The assistant's panel does not show it, by the owner's choice.
- Deleted: the block composer's card, "Suggest", the drawing's ask box, the list and the sheet of the bar's Ask, and the picture card, with their styles.
