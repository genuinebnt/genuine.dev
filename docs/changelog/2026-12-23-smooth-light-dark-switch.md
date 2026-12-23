## Light and dark swap smoothly
- The page takes its new colours in one step before the circle opens. Every control used to fade at its own speed inside the circle (217 fades on Home), so the new look showed as a grey patchwork first. `__setTheme` holds the fades off, so a device that switches by itself, Zen's page colour and Reduce motion get the same clean swap.
- The circle grows evenly for its whole 560ms. It used to start at full speed with a radius larger than the page, so it was over in about 100ms.
- It opens from the button that was pressed, in Safari too (which does not focus a clicked button), and from the header's corner for `T` and the palette. Picking System when the look is already the device's plays nothing.
- Only the parts with a transition name are restyled before it starts, not every element on the page.
- Diagrams are redrawn in the new colours once the circle has finished. Redrawing them while it opened held the page still for over a second in an article with diagrams.
- Festival drawings measure every card first and place their drawings after. Measuring and placing in turn laid the page out again for each card, which held a long article still for over a second at every switch (and when it opened).
