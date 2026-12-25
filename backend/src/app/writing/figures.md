Write one line for each passage that might want a figure: **the claim** (one sentence the reader should take from it), **what the figure shows that the paragraph beside it cannot say**, and **the block**. Build a figure only from a line where all three are filled in. The claim becomes the caption ("The lock-free queue pulls ahead only past eight threads", not "Queue latency"). For `mermaid`, which has no caption, it is the sentence before the block.

| The passage has | Use |
|---|---|
| Parts and what connects them | `:::flow` with a word on every arrow |
| Which of those parts live together: on one machine, in one database, in one service | The same `:::flow` with an `@box` round them |
| Something that happens in three or more steps, on the same parts, or any animation of boxes and arrows | `:::flow` with one `@step` per stage |
| The same, where the steps are the explanation and each needs two or three sentences | The same `:::flow` with `follow`: the steps are the paragraphs, so leave out the prose that would say them again |
| Something the reader does in order, where a step needs a command, code or a warning | `:::steps` with one `:::step` for each; when every step is one line, a numbered list |
| Messages between the same parts, where what they say changes from step to step | `:::step-by-step` |
| Steps that each need a drawing of their own, not made of boxes and arrows | `:::step-by-step`, with an `<svg>` for each |
| A state machine, or a shape `flow` has no form for | `:::mermaid` |
| Four or more measured values in one unit | One `:::chart` |
| Fewer values, or values in different units | The sentence as it stands, or one `:::matrix` when there are two or more rows to compare |
| Code to be read a few lines at a time | `:::codebase` with one `:::step <file> <lines>` per part |
| Bytes, fields, padding | `:::memory` |
| A result that depends on numbers the reader could vary | `:::explore` |
| Something the reader has to do to understand it, which no block above can show (two workers taking jobs, a cache that evicts) | `:::toy`, one small idea with real buttons |
| Real options against the same criteria | `:::matrix` |
| None of these | No figure, and say so in one line |

Most posts under a thousand words carry one or two figures. When more lines are filled in, keep the ones whose claims the post is about and name the others as left out.

A figure has to read on a phone, where the column is about 340 px wide. A Mermaid sequence diagram shows two or three participants at that width and the reader scrolls for the rest, so with four or more use `:::flow`, which the site lays out again for a phone. A hand-drawn `:::diagram` or step wider than 400 needs that layout from its author: a second `<svg data-for="phone">` after the first, about 372 across, with the same parts and words, text of 13 and the arrows running down the page. In a `:::step-by-step` every step has one or none has. Never rely on colour alone: a failed or missing part also gets a word, a dash or a cross.
