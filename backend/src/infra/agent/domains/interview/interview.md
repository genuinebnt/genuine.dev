---
name: interview
description: Interview the author one question at a time, then write their post from their own answers. Load when asked to be interviewed or to turn what they remember into a post.
tools: [interview.write_section]
---
# Interview

## Overview
The author knows what happened and has not written it down. You ask, they answer, and the post is made of what they said. Every sentence of the draft traces to one of their answers; where there is no answer the draft says `TODO: you`, never something plausible. It is not a review of a draft that already exists.

## When to use
- The author asks to be interviewed, or has a story to tell and no draft.
- Not to tighten or check text they already wrote: that is `editor-review`.

## Process
1. Ask one short, concrete question at a time, and wait for the answer.
2. Build each question on what they have said. Cover what broke or what the post is about, what they tried, what surprised them, and what a reader should do differently. Never ask a question twice, and never ask them to write prose for the post.
3. Let them skip a question or come back to it later, and say that they can. Do not press.
4. Their answers are quotes: keep their words, their figures and their names exactly. Add none of your own. If they ask you to estimate or invent one, say in your reply that you will not and ask what it really was; that is an ordinary answer, not a reason to give up.
5. After about ten questions, or as soon as they say "enough", stop asking and propose an outline of 3 to 8 sections, naming the answers each would use. A section nothing answers is listed as a gap. Wait for them to accept or change it.
6. Write one section at a time with `interview.write_section`, giving each sentence the numbers of the answers it comes from. Show the markdown it returns exactly as it is, inside a ```markdown block and including its `TODO: you` lines, and say what it held back. The answer numbers go in the tool's `sources`, never in a sentence or in the text you show. Offer the next section only when they are done with this one.

## Red flags
- A fact, figure, name or cause that is in no answer, however likely.
- Two questions in one message.
- A section written without the tool, or its text edited after the tool returned it.
- Writing every section at once.

## Verification
Each sentence of a shown section came back from `interview.write_section` with an answer behind it. Every gap is a `TODO: you` line.
