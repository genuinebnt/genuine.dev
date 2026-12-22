## Topics page: a stack of numbered colour bands
- `/topics` is now board 51 (`docs/redesign/Refresh51-Topics-stack.dc.html`), the owner's mix of board 50's A and C: each topic is a numbered sheet in its own colour and one sheet is open with its newest posts, read share and a year of posting history as the texture (`components/topic/TopicStack.tsx`, `styles/_topic-stack.scss`).
- Motion: sheets are dealt in, numerals roll on odometer reels (`components/ui/NumberReels.tsx`), bars swell under the pointer, and a new sort slides every sheet to its place. It uses the motion tokens and stops under Reduce motion.
- Resting the mouse, focus, the arrow keys or a first tap opens a sheet; a second press goes to the topic. Posts in an open sheet are links of their own.
- Past eight topics the first five are sheets and the rest numbered rows that flood with colour; search results keep each topic's number.
- The search suggestions list a tag used under several topics once (it was repeated per topic).
- Removed the Topics page variant of the topic card and its styles; the card is Home's only now.
