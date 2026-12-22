## Graph: the side panels end inside the window again
- The left column was capped at the full window height though it starts under the header and title, so its end (the View switches) sat below the window, and its `overscroll-behavior: contain` meant scrolling it never moved the page there. Both columns are now capped at the canvas column's height.
- At about 950 to 1100 px the sticky left column slid over the selected-page panel wrapped under it; the panel now sits under the canvas only.
- The columns use the shared edge fade to say there is more, and `fadeEdges` now follows sections swapped in later.
- "View" is a panel heading like the others, not body text.
