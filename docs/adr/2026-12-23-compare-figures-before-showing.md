# A changed figure is compared with the old one before it is shown

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context

Ask AI could change any figure, but the model worked from the figure's own source, the paragraph beside it and the question. It never saw the drawing, so it changed what was easy to change (a word, a colour) and could not tell a better figure from a different one. The owner asked on 2026-12-23 whether it knows enough to make a good suggestion: "Just suggesting is not enough it should be better".

## Decision

- An ask about a figure gets the whole section it stands in, the outline of the article, the source of the figure and a picture of it as drawn now. A sequence is one picture of all its steps.
- The change is drawn, and a second call compares the two pictures. They are called V1 and V2, and which one is new is drawn by lot. It answers which one helps a reader of this section more, why, and what is wrong in either.
- A change that is not better gets one more try with those reasons. If that is no better, the ask box says that it would leave the figure alone, and why. What is still wrong in a kept change is shown beside it.
- The assistant changes part of a figure with `docs.change_diagram`, and `infra/agent/figure_look.rs` compares its figure changes with the same question before the card appears.
- Code is not compared by picture: it has compilers and tests for that. A chart and a Mermaid drawing are drawn by the browser, so the assistant's side compares their source instead.

## Why

A model asked "is this better?" about its own work says yes. Not telling it which one is its own removes most of that, and the lot removes a liking for the first or the last. A comparison costs one more call for each ask, which is small beside a figure the owner has to check and throw away. Rejected: a score from 1 to 10 (every figure gets an 8), a list of drawing rules for the model (the renderer already guarantees layout and contrast; what is missing is what the figure should tell), and three versions to choose from (it hands the judging back to the owner).
