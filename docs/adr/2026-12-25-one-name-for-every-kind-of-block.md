# One id, one name and one definition for every kind of block, and any kind becomes any other

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: the part of 173 that lists which conversions exist

## Context
The owner asked a Mermaid sequence diagram to become `:::flow` and got Mermaid again. Two causes. The ask box chose how to write an answer by the kind the
block already had, so no answer could be another kind. And the kinds themselves were not told apart: a block had a menu label, a second title on its bar
and sometimes a third name in the message box, and "Diagram sequence" and "Sequence diagram" were two different things. The owner: "all types need to be
defined properly and consistant", "define all ::: blocks properly and consistantly with id and names", "Ui also should show proper name when editing and in
assistant etc".

## Decision
- `render::catalogue::kinds` lists every kind of block: its id, its one name, what it is in a sentence, other names people have for it. Kinds that are not
  directives of their own are in it too: plain Markdown, and Mermaid's sequence and state diagrams.
- Everything that shows a name reads it there: `frontend/lib/editor/blockKinds.ts` for the editor and the message box, `called` for what the model is told.
  `kindOf` says what a piece of Markdown is.
- An id that changes stays as an alias, which reads as the new one. A post is never rewritten for it.
- Any kind becomes any other. The catalogue lists only the conversions that are exact or have something to say (`conversions`); every other pair is there
  without being listed.
- `frontend/lib/editor/writeKind.ts` writes a whole block of the wanted kind from the old one, and is the one way to do it, for the ask box, Turn into and
  Make a block. An answer that is not of that kind, or cannot be drawn, is sent back and in the end refused; there is no free-form answer behind it.
- The model never draws a step-by-step drawing. It lists boxes, and what passes between them at each step (`diagram::stepped`).
- A kind that is named by id or name is taken at its word, without asking the model. Otherwise the model may say that another kind is wanted, and a second
  short call with the whole list picks which.

## Names

| Name | Id | What it is |
|---|---|---|
| Paragraph | `prose` | Plain sentences, in one paragraph or more. |
| Bulleted list | `bullets` | A list of points in no order. |
| Numbered list | `numbers` | A list whose order matters, a line or two each. |
| Task list | `tasks` | Things to do, each with a box to tick. |
| Quote | `blockquote` | Somebody's words set in from the side, with no source of its own. |
| Table | `table` | A plain table of rows and columns. |
| Code block | `code` | One listing of source code. |
| Sequence diagram | `sequence` | One still picture of messages: parts along the top, and arrows between them from first to last. Nothing in it plays. |
| State diagram | `states` | One still picture of the states one thing can be in and what moves it from one to the next. |
| Callout | `callout` | A highlighted box with a title, tinted by a tone. |
| Aside | `aside` | A short note in a character's voice, with an emoji avatar. |
| Pull quote | `quote` | A pull quote with an attribution. |
| Details | `details` | A section collapsed until the reader opens it. |
| Section label | `section` | A small label above a group of blocks. |
| Boxes and arrows | `flow` | Boxes joined by arrows, written one to a line and laid out by the site for a wide screen and for a phone. |
| SVG drawing | `diagram` | A still picture drawn by hand as SVG, in the site's colours. |
| Pasted SVG | `safe-svg` | An SVG from elsewhere, with scripts, links and embedded content taken out. |
| Step-by-step drawing | `step-by-step` | A drawing told in steps: one picture and one caption at a time, with Back, Next and Play. |
| Mermaid diagram | `mermaid` | One still picture drawn from Mermaid text: a sequence diagram, a state diagram or another kind Mermaid has. |
| Chart | `chart` | A bar chart drawn from a table of numbers. |
| Memory layout | `memory` | A struct's fields drawn byte by byte, with offsets, padding and size worked out from the types. |
| Sliders | `explore` | Sliders a reader moves, with dots, computed numbers and a verdict that follow from them. |
| Small toy | `toy` | A small working page the reader plays with: HTML, CSS and JavaScript in a sealed frame. |
| Equation | `math` | A formula on a line of its own, in LaTeX. |
| Recorded run | `trace` | A recorded run of the assistant that readers step through. |
| Code project | `codebase` | A small program as files in tabs, with an optional walkthrough. |
| Timeline | `timeline` | Dated entries down a vertical line, newest first. |
| How-to steps | `steps` | Instructions in numbered steps, each with room for text, code and pictures. A reader ticks a number when it is done. |
| Tabs | `tabs` | Versions of one thing, in tabs or side by side. |
| Link card | `link-card` | One link as a card: its title, a line about it and its site. A YouTube video plays in it. |
| Build phases | `accordion` | The numbered phases of a build, each opening to its decisions. |
| Design decisions | `signals` | A grid of design decisions with the reason for each. |
| Fact pills | `meta-pills` | Small label and value pills. |
| Icon cards | `icon-cards` | A stack of cards, each with an icon, a title and a description. |
| Comparison matrix | `matrix` | A table in a frame: options against criteria, or who talks to whom. |
| Coverage grid | `grid` | A coverage grid of short item and description pairs. |
| Tech stack | `stack` | A grid of tools and the job each does. |
| Service cards | `cards` | A grid of cards, one per service or bounded context. |

## Why
- A name in two places drifts; a test can hold one list to "no two are alike", but not three.
- Asking the model to choose a kind inside every question would need the whole list in every instruction. Most asks are changes, and pay nothing for this.
- With `:::flow` the same arrow lights again but cannot say other words the second time, so a sequence of messages needs a drawing of its own.
