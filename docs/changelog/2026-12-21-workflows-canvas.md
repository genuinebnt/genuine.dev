## Workflows canvas
- The workflow editor gets a List | Canvas switch above the steps. The canvas draws the same steps as boxes in the order they run, joined by lines; a branch's yes and no ways stack and meet again after it (an empty way is a dashed "Nothing" box), and what a For each or Try again repeats sits right after it.
- Pick a box to edit it with the same fields as the list, move it earlier or later, remove it, or add a step after it; both views change the same steps, so nothing is lost switching between them.
- Layout and tree edits are pure functions in `lib/admin/workflowCanvas.ts` (`layout`, `locate`, `replaceStep`, `changeList`) with Vitest cases for sequences, branches, empty ways and maps. Boxes scroll inside the canvas (no page scroll, no visible scrollbar).
- Board 28b gets the canvas drawn; the older section 7 canvas (with Tool and Role nodes) is the earlier concept — there is no Tool step, every tool call runs through an Ask the assistant step.
