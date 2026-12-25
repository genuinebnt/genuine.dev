## The new AI features, tried on a real model and put right
Everything built on 24 and 25 December for Ask, sketches and the chat had only been checked with scripted answers. It was run on a strong and a light model,
on desktop and phone (table in `docs/AI-LIVE-FLOWS.md`), starting with the owner's Mermaid diagram. What that led to:
- Boxes and arrows: two arrows between the same boxes are two lines with their own words, whichever way they point; they were drawn over each other. A
  returning arrow goes round the words of the ones inside it. Long names of boxes stand on two lines where a phone needs it.
- A step-by-step drawing the site made is changed through its list of boxes and steps (ADR 2026-12-25-a-stepped-drawing-is-changed-through-its-list).
  Adding a step was refused every time, because the layout for a phone was missing from it. Any other picture's phone layout is now changed with it.
- A sequence diagram turned into boxes and arrows keeps one box for each participant. Now and then every message became a box, joined by "then".
- The assistant draws a step-by-step drawing from boxes and steps too (`docs.insert_diagram` with `kind`). It wrote each picture by hand, which a light model
  gave up on.
- The check before a card no longer judges how a block is written, which the site has already checked: it refused good charts for not being Markdown tables.
- From a photo: the picture held beside a sequence photo was blank (the press motion faded it) and then lacked the words of the messages. The block goes where
  `/photo` was typed, not one paragraph lower.
- "Too long" as a rule says "two or three sentences, no lists or headings". Told only to be short, the model still wrote a page.
- A drawing's new version is not described by how many words it has; the card in the chat says what a block is about and where it goes without the slash
  words or Markdown signs; a chart in the chat has its space back under the bars.
- The head of a step-by-step drawing keeps its height in the editor, where its button is hidden.
