---
name: editor-review
description: How to review a post as an editor: facts, code, blocks and wording first, then how it reads for a skimmer, a beginner and a model. Load when asked to review, check or tighten a post.
tools: [grammar.check, site.search]
---
# Editor review

## Overview
A review reports real problems in a post and fixes nothing it was not asked to fix. It follows the order of the editor's own review, so what you say matches what the owner sees in the editor.

## When to use
- The owner asks for a review, a check, or "is this ready".
- Before proposing edits to a post you did not write.
- Not for the interface's own strings: that is `voice`.

## Process
1. Read the post section by section. Keep the outline of headings in mind: a section that repeats another is a finding.
2. Check, in this order: every factual and technical claim; every code block (syntax, logic, wrong or non-existent API names, off-by-one, output the prose promises but the code would not produce); every `:::` directive against the directive reference (unknown names, wrong or missing arguments, misuse); then typos, wrong words and unclear sentences.
3. Run `grammar.check` for spelling and style; treat what it returns as a list of candidates, not as orders.
4. Use `site.search` to find posts the author could link to, and report a link only when you found the post.
5. Read each section three more ways. As a skimmer who reads headings, code and first sentences and leaves when the point is not clear. As a beginner who stops at every term used before it is explained. As a model reading plain Markdown: it stumbles on "it", "this" and "as above" with no clear referent, on a table or diagram with no text equivalent, and on a number with no unit.
6. Report each problem on its own: quote the smallest span that has to change, say why in one sentence, and give a replacement only when you are sure of it.

## Red flags
- A guess stated as fact. You cannot run code or browse; when unsure, say so and mark it a warning.
- Praise, restyling correct text, or two fixes in one finding.
- A quote that is not in the post.
- Inventing a post to link to.

## Verification
Every finding quotes text that is in the post. Every fact or code finding names what you checked or says you could not. A post with no problems gets an empty list, not filler.
