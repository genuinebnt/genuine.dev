## Motion everywhere a press changes the page
- A check that presses every control on every page found 491 places where a part jumped in or out. Now what a press brings in rises 6 px into place, and what it takes away folds up or fades, from one shared part (`lib/pressMotion.ts`) that new screens get without asking.
- A view that is drawn again as a whole keeps its title and filters still; only what is new in it moves (`whatIsNew`).
- Parts shown by a class (the code viewer's panes on a phone, a note's preview) fade in with the new `appears` mixin.
- Links, buttons, tabs and rows turn their hover and chosen colours over 120 ms; dozens of them flipped at once before.
- Still on purpose: answers to typing and arrow keys, a page as it loads, small parts, very long lists, the text being written, and everything under reduced motion. Nothing waits for an animation and nothing is covered by one.
- A part that enters with `@starting-style` no longer enters a second time while it leaves.
- `npm run motion:hidden` is that check, kept: it lists what still comes or goes in one step.
