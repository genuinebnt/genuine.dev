## Editor: the AI tab lists tools by what you are doing
- `EditorRoom.dc.html` section 2, approved. The 19 chips are four stages, Draft, Revise, Check and Publish, and each tool is a row that says what it does and what it costs: free, small or model. The stage is remembered for each post. `lib/editor/stages.ts` holds the list.
- Results stay open together. A new one goes on top and folds the others to a line that says where they stand ("4 of 7 fixes left"), and a folded one keeps working. Fold and Close sit in each card's head (`ResultHead`), and Clear finished takes away those with nothing left to decide.
- A result is placed where its text is now: writing on above it no longer sends a diagram, a stamp or a tightened section to the wrong place, and a block that is gone is said to be gone (`useHeldRange`).
- Duplicates are one tool: Posts to link is Suggest links, Check the code claims is Read the code too in Check claims, Review before publish is Open Checks, Tighten for a paragraph is Shorten, and the three readers are Read it as….
- Shorten works with nothing selected, on the paragraph the cursor is in.
- The Tools tab lists only what fits the cursor; the rest is one press away. `/` still finds every tool.
- Pictures is under Draft, not Check as drawn: it makes a picture, it does not check one.
- Compare with the draft reads a purpose that asks for an order by block numbers: a live run passed a section that put the code first when its purpose said not to.
- The workspace can no longer slide sideways to the closed panel's rail when something is scrolled into view.
