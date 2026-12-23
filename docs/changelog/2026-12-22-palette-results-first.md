## ⌘K shows real results; the assistant waits behind ⇥

- The results no longer hold anything from the assistant: the "Ask: …" row that always came first, the "On this page" actions and "What should I do next?" are gone from them, typed or not. The owner asked for this, because suggestions stood above the posts being looked for. It replaces the "Ask row first" rule of M102.
- ⇥ goes to the assistant. Words already typed are asked straight away; with an empty box it lists the page's actions, the next things to do and earlier conversations. ⇥ again brings back the same tab and the same search, and the conversation is still there on the next ⇥.
- On a phone, which has no ⇥, the ✦ Ask tab does the same and stays in view while the other tabs scroll.
- The owner's results tabs turn with ⇧⇥. A reader, who has no assistant here, keeps ⇥ and ⇧⇥ for the tabs.
- `!` and `?` still go to the assistant. There is now one place for an answer, so `InlineAnswer` is deleted; its source chips moved to the Ask answers, and ⌘↵ opens the conversation in the panel.
- A question that fails keeps its words and offers "Try again" instead of disappearing.
- A question such as "posts about rust this month" is sent whole. It used to be cut down to "rust" by the search's own reading of it.
- A ⌘K pressed while the palette's script is still loading opens it. The launcher used to stop listening as soon as it asked for the script, so a press in that moment was lost.
- The search box takes the focus before it is painted, and a part drawn in the browser knows at once whether the owner is signed in, so a Tab pressed right after ⌘K reaches the assistant.
