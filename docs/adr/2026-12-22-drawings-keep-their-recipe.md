# Drawings keep their recipe

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context

The assistant described a drawing as boxes and arrows, the renderer drew it, and Insert stored only the SVG. The next request had to redo the whole picture: nothing could say "add an arrow here", keep two changes of three, or lay the same drawing out for a phone, where a wide one was cut off. The owner approved the board `redesign/AskDrawing.html` on 2026-12-22 ("Build all four, in order").

## Decision

`:::flow "Caption"` stores a drawing as the lines it is made of, and the renderer draws it when the post is rendered (`render::diagram::recipe`):

```text
:::flow "How a job is retried"
@about The API puts a job on the queue, and a worker that fails puts it back.
api fnc: API
queue: Job queue
worker vio: Worker
api -> queue: push
queue -> worker: take
worker --> queue: retry
:::
```

- A line is a box (`id [tone]: Label`), an arrow (`from -> to: label`, `-->` for a dashed one) or a setting that starts with `@`, which no id can. Every line that cannot be read is named.
- A drawing wider than a phone is laid out twice, across and down, and the page shows the one its column has room for. Each part carries `data-part`, the same name in both layouts.
- A change is a list of small edits (`render::diagram::edit`: add, rename, colour, remove, connect, disconnect, relabel). Each is accepted or refused on its own with a reason, and what an edit does not name stays as it was.
- In the editor (`components/editor/drawing/`) the model answers with those edits. The renderer checks them, sends a refused one back, and draws the result in place; the post changes only on Keep. A `:::diagram` is turned into a recipe when it is first asked about, and only if the owner takes the new drawing.
- `@step queue, queue -> worker: A worker takes the next job.` is one step a reader can play: the parts it lights and one sentence. The steps share the one drawing, so a changed box is changed in all of them, and a part that is taken out leaves the steps too. `:::diagram-sequence` stays for steps that each need a drawing of their own.
- `follow` after the caption makes the steps paragraphs of the article; the drawing stays in view and lights the one being read (2026-12-23).
- `@box Postgres: jobs, history` draws a named box round others that live together (2026-12-23). The layout treats it as one thing: an arrow that closes a circle between two such boxes runs against the layers, so a box is never split by what comes back to it, and everything that is not in it is kept outside (`render::diagram::groups`).
- Which words of the article name a box, which sentence tells a step, and whether the text gives another number than a label are worked out from the text and the labels when they are shown (`lib/drawingWords.ts`, `lib/editor/drawingDrift.ts`). Nothing about them is stored, so nothing goes stale when either side is edited.
- The editor's "Add a diagram for it" and the assistant's `docs.insert_diagram` write a `:::flow`. `docs.animate_diagram` reads one. `:::diagram` stays for hand-made SVG and for every drawing already published.

## Why

The recipe is a tenth the size of the picture, a person can read and correct it, and a diff of it says what changed. Rejected: keeping the JSON spec in a comment beside the SVG (two copies that drift apart when one is edited), Mermaid as the stored form (its layout runs in the reader's browser, moves everything on a small edit, and has no stable names for its parts), and scaling the wide drawing down on a phone (its words fall under a readable size).
