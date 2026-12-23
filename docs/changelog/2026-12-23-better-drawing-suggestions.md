## Suggestions for drawings that are better, not only different
- Ask AI on a figure now reads the whole section and the outline and looks at a picture of the figure, because it used to work from the figure's source and one paragraph and changed what was easy to change.
- "Make it clearer" is the first suggestion on every figure: the model says what the text explains and the figure does not, and fixes that.
- The changed figure is compared with the old one before it is shown, without telling the model which is new. One that is not better is tried once more, and then the box says it would leave the figure as it is, and why (ADR 2026-12-23-compare-figures-before-showing).
- Step-by-step drawings and pasted SVGs get the same ask box; an answer can add a step, change its words or shapes, or drop it, and the preview opens at the step that changed.
- The assistant has `docs.change_diagram` to change part of a figure instead of rewriting the block, and its figure changes go through the same comparison before the card appears.
- "Check it" under a drawing only reports problems it can name in the text or in the drawing, not matters of taste.
