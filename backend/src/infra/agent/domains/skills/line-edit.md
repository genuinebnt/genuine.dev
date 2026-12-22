---
name: line-edit
description: How to tidy the wording of a post without changing its voice: grammar, spelling, clarity and flow. Load when asked to clean up, proofread, polish, tighten or make a passage read better.
tools: [grammar.check, docs.replace_text]
---
# Line edit

## Overview
A line edit corrects what is wrong, clears what is hard to follow, and leaves the rest exactly as the author wrote it. The result is the author's text with a short list of changes, each one small enough to accept or refuse on its own.

## When to use
- "Clean this up", "proofread", "polish", "make it read better", on a passage or a whole post.
- Not for facts, code or structure: that is `editor-review`. Not for the interface's strings: that is `voice`.

## Process
1. Run `grammar.check` on the passage, one section at a time. It is a list of candidates and some are wrong.
2. Read each sentence and put it in one of three groups:
   - **Wrong**: spelling, grammar, a wrong word, a product's name, a term spelled two ways. Correct it. For a term spelled two ways use the spelling the author uses most.
   - **Unclear**: you had to read it twice to know what it says. Change the fewest words that make it clear, using words already in the text.
   - **Works**: everything else, including sentences you would have written differently. Copy it unchanged.
3. Carry over how sure the author is. "I believe", "last time I looked", "about" and "it felt right" are information: with them gone, a guess reads as a fact.
4. Carry over how the author sounds: fragments, jokes, semicolons, asides in brackets, the tense, "I" and "we", a one-word sentence.
5. Keep to what is there: the same facts, numbers, opinions and blocks, and no sentence the author did not write. When a sentence needs something only the author knows (a figure behind "much faster", what "both" means), ask for it under "Your call".
6. In a draft, propose each change with `docs.replace_text`, quoting only the words that change. Otherwise give the passage once, whole.
7. Finish with two short lists:
   - **Changed**: before → after, and the reason in a few words. One line each.
   - **Your call**: what you left alone and why it may need the author: a claim with no figure, a hedge to check before publishing, a sentence with two readings.

## Example
Before: "Autovacuum could'nt keep up, which, fine. The default is 50 I think, so we doubled it."
After: "Autovacuum couldn't keep up, which, fine. The default is 50, I think, so we doubled it."
Changed: could'nt → couldn't (spelling); 50 I think → 50, I think (comma).
Your call: "The default is 50, I think": check it before you publish.

## Red flags
- A sentence that says more, or says it more firmly, than the one it replaces.
- A paragraph where every sentence changed: that is a rewrite, and nobody asked for one.
- "I only trimmed" above text with a new sentence in it.

## Verification
Put the two versions side by side. Every difference is in the Changed list. Every number, name, hedge, joke and block in the original is still there, and nothing is there that was not.
