## The assistant opens sooner on a phone
- Opening any bottom sheet restyled the whole page behind it, twice: `--vv-top` and `--vv-height` were written on the root, which every element inherits from, and read back in between. They are now on the sheet itself. On Home, on a processor slowed four times, the tap on Assistant takes 108 ms of work instead of 499.
- New chat works while the conversation left open is still loading, and that load shows the shape of a conversation instead of an empty panel. What was waiting to be sent in the old conversation stays there.
- A stored answer says whether its run changed anything (`changed`), so only those are asked for their list of changes. Reopening a conversation of fifteen answers made fifteen requests for lists that were empty.
- The renderer is fetched when the owner starts typing or a conversation is shown, not as the panel opens, and the last conversations are kept between two empty chats.
- A question waits at most 1.5 seconds for its embedding; after that memories are recalled by words, as when the provider fails.
