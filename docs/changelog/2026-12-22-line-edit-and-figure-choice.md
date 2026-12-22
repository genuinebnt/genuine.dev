## Line edits keep the author's voice, figures carry one claim each
- New assistant skill `line-edit`: fix what is wrong, change the fewest words where a sentence is unclear, leave the rest, and list every change. Without it, "clean this up" dropped "I believe" from a guess and added a sentence the author never wrote.
- `article-blocks` now says how to choose a figure: one claim each, which becomes the caption; which block fits which content; what fits on a phone; and when a post needs no figure. Without it the same post got two charts for four numbers the sentence above already gave, and a sequence diagram that ran off a phone.
- The assistant's `grammar.check` reads Markdown: code, tables and the data in `:::` blocks are skipped (it used to suggest "rag" for `rng`), and quotes still match the draft exactly.
- Which blocks hold data and which hold sentences now comes from the block registry. The claim checker used its own list, which missed charts, memory layouts and sliders and read their rows as sentences.
- Ideas adapted, no text copied: WillyPillow/writing-skills (Unlicense), ghanemzadeh/claude-skills (MIT), nicobailon/visual-explainer (MIT), getsentry/skills (Apache-2.0).
