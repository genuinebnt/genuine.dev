## Read a post with every suggestion in it, then say yes once

- **Read it finished.** When two or more suggestions wait for one post, the assistant shows one card instead of a stack. It opens the post as it will read, drawn as the site draws it, with a mark at every change. Tap a mark to see why, and keep it or leave it out. "Show one by one" still brings the cards. A single suggestion keeps its small card. Built from `docs/redesign/ReadFinished.html`.
- **Your attention goes where it matters.** Typing slips, punctuation, shorter wording, picture descriptions and links within the same site start ticked. A changed number, fact, piece of code, drawing or block waits for Keep and is never applied before it. The site decides which is which by comparing the words (a slip is a word the dictionary does not know, for a close one that it does), never by what the assistant says about its change.
- **Finished, Changes, Original** show the result, old and new side by side, and the text as it is saved.
- **Apply turns into Undo all in the same place.** Each change can also be taken back or put back by itself. What you left out is turned down when you close the screen; what you did not decide keeps waiting.
- For a live post the changes go to the editor as before, and the screen offers to open it.
- Links to a site the sentence did not link to before wait for a look, and pictures or frames a suggestion would load from another site are named instead of loaded until you apply it.
- An answer given in one place on the page now reaches the others, so a card answered in the finished reading leaves the chat and the Inbox at once and its Undo is listed there.
- Suggestions that change words can say why in a sentence (`why`), which the screen shows. The action journal keeps which suggestion each change came from (`action_journal.call_id`).
