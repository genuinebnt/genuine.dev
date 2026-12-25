# Live AI flows (standing checklist)

Unit tests with a fake model cannot show that an AI feature works for the owner. Before an AI change merges, run every
entry point below through the real UI, against a real provider, on a **long** draft (about 1,500 words with code).
CI runs one part of this by itself, [the writing check](#the-writing-check); the rest is run by hand, because it spends provider money. Record what was run in the PR.

## What was missed before (2026-12-19)

| Symptom the owner saw | Real cause | Why tests missed it |
|---|---|---|
| "instruction must be at most 4000 characters" on opening any post | The cover picker sent all 349 cover options (33,000 characters) as the *instruction*, on every editor open | Tests used short instructions; the cover call only runs in the browser |
| Settings "Test" button failed with a 502 on Gemini | The test asked for 4 tokens and Gemini 3 spends them on thinking before it writes a word | The fake model has no thinking |
| "AI took too long" with no cause | Cloudflare answers 524 after 100 s of silence, and the editor can only guess | No test crossed a gateway |
| Titles, summary, tags and tighten failed on long posts (found by reading the limits, then checked live on 47k characters) | The draft sent as background was refused above 20,000 characters | Tests used 12,000-character drafts |
| "prompt must be at most 4000 characters" in the assistant chat | A pasted section is longer than the limit | Tests sent one-line prompts |

## Run it

1. `service postgresql start`, create a throwaway database, start the backend with `DATABASE_URL`, `ADMIN_PASSWORD`,
   `RENDER_WASM_PATH` and the provider key **inline in the command's environment** (never in a file).
2. Set the provider in Settings > AI (or `PUT /api/admin/ai/settings`), switch every feature on, and check
   `POST /api/admin/ai/test` answers 200.
3. Save a long draft (`POST /api/admin/docs`), start `next dev -p 3107` with `API_INTERNAL_URL`.
4. `BASE=http://localhost:3107 PASSPHRASE=... SLUG=<long draft> POST_SLUG=<published post> node frontend/parity/live/ai-flows.mjs`
   (`NODE_PATH=$(npm root -g)`, `CHROMIUM_PATH=/opt/pw-browsers/chromium`). Use `localhost`, not `127.0.0.1`: `next dev`
   blocks its scripts for another origin and the page never hydrates.

## Entry points the script drives

- [x] Editor open on a long draft (the cover picker asks the AI by itself)
- [x] AI tab, by stage: Title and hook lab, Suggest an outline, Continue writing (Draft), Tighten this section (Revise), Suggest links, TL;DR (Publish)
- [x] ⌘K Ask: the assistant answers (agent run), earlier conversations listed (2026-12-19)
- [x] AI tab: Review the whole draft (every section read, one finding accepted into the draft, then undone; 2026-12-19)
- [x] Assistant page: ask it to change a draft passage; the Allow card shows a word diff, the draft is unchanged until Allow, then saved; the What changed list offers Undo (words back in the draft) and Redo (needs a draft with a unique sentence: EDIT_QUOTE, EDIT_REPLACEMENT)
- [x] Assistant page: ask it to add an idea; the Allow card is the press, the lane has it after Allow, and the What changed list's Undo removes it and Redo puts it back (2026-12-20)
- [x] Assistant page: define a glossary term and set a redirect; each Allow card is the press, Undo takes it back and Redo puts it back (2026-12-20)
- [x] AI tab: Check metadata opens one card (description, tags, alt text, search preview); a suggestion is accepted (2026-12-20)
- [x] Assistant page: rename a tag; Allow card is the press, Undo restores every post and alias, Redo renames again (2026-12-20)
- [x] Assistant page: start a series, then choose its parts; each Allow card is the press, Undo and Redo check the Library (2026-12-20)
- [x] Assistant page: add a change note to a published post, set its social card, open a review link; each Allow card is the press, Undo and Redo checked against the admin routes (2026-12-20)
- [x] Assistant page: change the writing goal, the code font and add a dictionary word; each Allow card is the press, Undo and Redo checked against the admin routes (2026-12-20)
- [x] Assistant page: two changes in one run, Undo run takes both back (2026-12-20)
- [x] Assistant page: delete a glossary term, schedule a draft, delete a draft; each Allow card is the press, Undo and Redo checked (2026-12-20)
- [x] Assistant page: approve a guestbook note, delete a guestbook note, delete a comment, close a review link; Allow, Undo and Redo checked (2026-12-20; the free key needs spacing between steps)
- [x] Assistant page: a test mail with no sender set is refused before any card (2026-12-20)
- [x] Assistant page: run the content backup, Allow, no Undo offered (2026-12-23)
- [x] Assistant page: remove a change note; Allow, Undo and Redo checked (2026-12-23)
- [x] Assistant page: with "turn on and tell me" on, a setting is applied with no card and Undo takes it back (2026-12-20; the settings panel has no sideways overflow at 390 px)
- [x] Inbox: a change left waiting is listed and Accept applies it (2026-12-20)
- [x] Assistant page: copy a post into a draft, turn an idea into a draft, start a series from a template; Allow, Undo (draft removed, idea back on the lane), Redo (2026-12-20)
- [x] Review: a misspelt directive name comes back with its fix, no model call (2026-12-20)
- [x] Selection tooltip: Shorten (a word-level diff, then Tweak and Reject), Ask and Make block (both end in the small chat under the item, since 2026-12-25)
- [x] Slash menu: `/ai <sentence>` ends in the composer card
- [x] Assistant page: a short question, then a 9,000-character paste
- [x] Floating panel
- [x] Guest helper (Companion) asking about a post

Not driven yet, run by hand when touched: the `/ai` slash actions and `/ai <sentence>`, From notes, alt text, Make block,
the Settings > AI page itself, the restart-resume path (`kill -9` the backend mid-run, restart, the run finishes and its
turn is recorded: done 2026-12-19, resumes = 1).

## Editor tools, run live 2026-12-22

A free Gemini key (`gemini-3.5-flash-lite`), "Send only the selected block" on, a 250-word sample draft about fsync with a
doubled word, an unlinked claim and a wrong statement planted in it.

| Tool | What came back | Fixed because of it |
|---|---|---|
| Rewrite, Shorten, Expand, Fix tone | 1 to 8 s, once 28 s on the free tier; links, code and bold kept | |
| Suggest (3 versions) | three real alternatives, 1 call | versions showed backticks as text, and the card opened below the window |
| Continue writing | 2 to 8 s; joins mid-sentence | double spaces at the join |
| `/ai <sentence>` | the table that was asked for, 15 s | Enter ran the first listed action instead of the sentence |
| Transition, Clarity pass, Style pass | one good bridge; one fix each | |
| Cut to N | 4 cuts, 56 words | |
| Title and hook lab | 5 titles, 5 openings, 3 s | a 503 showed the provider's raw JSON |
| Reader questions | one good question per section | |
| Define | right for a real term, nonsense for a stop word | the card said it had read the draft when it had not |
| Explain the command | every flag | `-x -z -v -f` were dropped for a command that writes `-xzvf` |
| Complexity note, Regex explainer | right, and the regex examples were run | two equal parts of an expression shared a React key |
| Check against my other posts | nothing for 1.8 ms against 7 ms in the same sentence | one figure in common hid the one that differed |
| Check metadata, Check claims | 4 suggestions; 5 claims without a source (no model) | |
| Review the whole draft | caught the wrong statement about Postgres; missed "and and" | |
| Newcomer, AI reader | 6 and 1 sensible findings | |

The small model misses doubled words and figures that disagree inside one draft; the grammar check underlines the first.

## Everything, run live 2026-12-23

A free Gemini key (`gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite` when the first model's day was spent), sample posts only,
every step of `ai-flows.mjs` and the tools below. All of it answers; the last column is what had to change first.

| Feature | What came back | Fixed because of it |
|---|---|---|
| Chat: a diagram, an animation, an SVG, a chart, a demo with a slider, a memory layout, a code walkthrough, a table | each a block that renders, waiting for Allow | runs stopped at the token limit before the block was written; animations were hand-drawn SVGs, now `docs.insert_diagram` takes `steps`; arrowheads that no marker defined and colours the site lacks are refused; a walkthrough is a `:::codebase` with steps |
| Start a post, Make from an idea, notes from an address, the promise check | a draft with its figures and references | a chart could show numbers nobody gave; a line to check now follows it. The same to-do was written once per section |
| Selected text: Shorten, Ask, Make block, a question | a word diff, an answer | a question was answered in place of the text; it is answered in the panel now |
| `editor.run_tool` in the chat | the tool's own card | a post in no series failed every call with a 422 |
| Web research, package and advisory lookup, statistics, grammar | right, with sources when there were any | an answer from memory said "according to the man page"; it now says it was not checked |
| Memory: remember, suggest, seed, conflicts | sensible notes | the same note was suggested again in other words |
| 27 changes on the assistant page and in the inbox, with Allow, then Undo and Redo where the change has them | all right | old waiting changes pushed the answer out of view |
| A routine from a description ("Describe it") | saved, ran, told the owner | a placeholder that does not exist; it is asked once more with the server's reasons |
| Check against my other posts | one real clash of figures | the rows of a card block were read as one sentence |
| Split into a series, Read it as a skimmer, series continuity, Make the whole post visual, Visual pass | right; Split says when a post is too short | Visual pass said a post with a `:::flow` had no diagram |
| Drawing from a photo | four boxes and three arrows, every word right | open: the second look reports that an arrow is curved, and the drawing is made once more for nothing |
| Picture and text file on a message, microphone (Gemini, English, a robot's voice) | both understood; two names misheard | |
| Readers' helper: question, summary, explain, reading path; asked to list the drafts | quotes with their section; refused the last | |
| The free key's limits (15 requests a minute, a daily one per model) | it waits up to 40 s by itself, then says how many seconds are left | the raw answer of the provider was shown, or "wait a moment" when an hour was left |

Not tried: files in PDF, an OpenAI or Anthropic key, an iPhone's microphone, image generation (its own quota), running code (needs the
runner), "Animate this diagram", "Rewrite to my voice", a web search service (only the open sources: Hacker News, Wikipedia, MDN, docs.rs).

## Added since, not run live yet

- `ONLY="packages:"` asks the eight questions of `backend/tests/data/package_cases.json` (misspelt, missing, taken back and
  out-of-date packages) and holds each reply to what it has to say and must never say.

## Drawings, run live 2026-12-23

The same key and model. A sample post with six figures that each leave out something their text says, "Make it clearer" on each,
before and after AGENT-PLAN 70.5.

| Figure | Before | After (last of several runs) |
|---|---|---|
| `:::flow`, no failure path | three words on arrows | the retry arrow and the dead letters after five tries |
| Pasted SVG, one bar of two | a title | worker B at 30 seconds; in one run of three also the time both work |
| `:::step-by-step` | no ask box | worker B waiting; the order is not always right and skipping a locked row is often left out |
| `:::chart` | "higher is better" | the third bar the text gives |
| `:::mermaid`, wrong ending | a queue and a database from nowhere | the right ending; once the wrong arrow stayed beside it |
| `:::flow` that is fine | another colour and two new names | one measure from the text on its box |

Seven good figures of the sample posts: six were left alone. One made of loose boxes got more loose boxes: a figure of that kind
needs drawing again, which this does not offer.

In the assistant: `docs.change_diagram` for a flow (failure path, steps), a pasted SVG redrawn with both workers side by side. A
run costs about 25,000 tokens a step, so on the free tier wait 45 seconds between two.

What the small model still gets wrong: whether two things overlap in time, and where in a sequence a step belongs. The comparison
finds about half of it. Not run live: the comparison with a model that reads no pictures.

## Lighter steps, before and after, 2026-12-23

The same four asks in the chat with `gemini-3.1-flash-lite`, first with every tool in every step (`run.open_tools` switched off), then
with the tools a step needs (ADR 2026-12-23-a-step-shows-the-tools-it-needs). Input tokens as Gemini counted them.

| Ask | Every tool | The tools it needs |
|---|---|---|
| Save an idea for a post | 5 steps, 127,513 | 2 steps, 21,634 |
| Set the due date of a draft to next Friday | 2 steps, 50,665 | 3 steps, 30,752 |
| Latest version of a crate, and its advisories | 3 steps, 76,402 | 4 steps, 42,045 |
| A diagram of who does what on a commit | 5 steps, 134,965 | 4 steps, 49,066 |
| **Together** | **15 steps, 389,545** | **13 steps, 143,497** |

One run each, so the number of steps is partly chance; the size of a step is not (25,970 tokens on average before, 11,038 after).

- The free key counts three things for each model: 15 requests a minute, 250,000 input tokens a minute, 500 requests a day. The old
  steps used up the tokens after about ten; the new ones leave room for all 15 requests. The requests are the limit now, so a step
  saved is worth more than a smaller one, and a day of trials uses up the owner's day.
- The first round, twenty asks with `gemini-3.5-flash-lite` (glossary, tags, theme, series, grammar, publishing, backup and so on):
  16 used the right tool. Two were fixed and right in the next round (a due date, where the model wrote `calendar:set_due`; an idea it
  said it had saved and had not). Two had other causes: 503 from Gemini, and a `:::explore` with a condition inside its formula, which
  that block does not have.
- Changed because of it: names are listed in full and understood in any spelling (`calendar:set_due`); an opened tool leaves the
  list, because a small model opens whatever it reads there; the assistant is told today's date.

## The six drawings of `DrawingAndMedia.html`, run live 2026-12-24

A free key, two sample posts (a job queue in Postgres, a buffer pool) and eight pieces of code, first through the API and then in the
editor itself.

| Feature | First try | After the fixes |
|---|---|---|
| Missing cases | unreadable for every piece of code: a case's parts came side by side, not nested | a break found, run and mended in the first round for four of eight; three have no break; one says it needs a database |
| `:::steps` | right, but added under the text it was made from | takes the text's place; once in about four runs the model only said that it had, and now it is asked to do it |
| A drawing that follows the text | two steps, or the paragraph said twice | three to five steps in the paragraph's place, with the arrows that belong to each |
| `@box` in `:::flow` | right on one post; two plain boxes on the other | not changed |
| A cover from a chat | three that fit, with the reason | not changed |
| `:::toy` | refused every time: the script rule read the toy's own code | made on both posts, in 30 to 60 seconds; one with an error in its script was sent back by the trial and came back working |

What the small model still gets wrong: a drawing of what lives where can come out as two boxes with nothing in them, and it opens a tool
it already has now and then, which costs a request.

## A long plain post made rich, and every block's own AI menu, run live 2026-12-24

The owner asked for it: one post of 1,500 words with nothing but text ("The queue that never left the database"), and one request beside it:
"Make this post rich. It is only text now. Add diagrams, animations, charts or code where they really help the reader, and leave my own
words alone." The same post and the same request on a light model and on a stronger one, the stronger one at its own thinking and at High.

| | Light, before the fixes | Light, after | Stronger | Stronger, High thinking |
|---|---|---|---|---|
| Additions | 2 | 3 to 4 | 6 | 7 |
| Kinds | two drawings; it also said it had added SQL, and had not | drawings, SQL, a chart | two drawings played by steps, one drawing, table and index, query, chart | a demo to press (plain, locked, skip locked), two drawings by steps, three pieces of SQL, chart |
| Figures | one chart had a figure the post does not give | right on the last run | the post's four | the post's four |
| The owner's words | untouched | untouched | untouched | untouched |
| A declined drawing | proposed again at once | not proposed again | not proposed again | none declined |
| Tokens written | 3k to 5k | 3k to 5k | 11k to 12k | 32k |
| Start to finish | 1 to 2 min | 2 min | 1.5 to 3 min | 4 min |

The stronger model also said which sections it left as text and why, that the SQL had not been run, and where the post disagrees with itself. Undo run
took seven changes back and the post was the same to the letter; seven Redos brought it to the same rich text.

What it led to (all in the same change as this section): an answer that says something was added when nothing was is sent back; an empty answer is
asked for again; a declined change comes with a note not to propose it again; every added block answers with which sections are still only text; a
chart with figures the post does not give is a finding; `code` can be put in like any other block; the output cap leaves room for thinking on every
provider that counts it; labels on arrows are moved apart in every drawing, and an arrow is drawn under the words it crosses.

**The AI menu on each block (N14).** "Improve what is inside", "Add a part", "Reorder or remove" and "Explain" were each pressed in the editor on every
kind of block that offers them (29 kinds for Explain), on the light model. Improve at first padded a block with made-up facts or turned it into another
kind: the instruction now allows only cutting and rewording, and the answer is checked against the block it came from. Quotes, drawings with source of
their own and numbers no longer offer it. The answers were accepted, saved and undone.

What the light model still gets wrong: Explain now and then names one of its own tools, and it picks two drawings that say nearly the same thing.

## The new Ask, sketch and chat features, run live 2026-12-25

Built with scripted answers on 24 and 25 December, then run on a strong and a light model in a throwaway copy, on desktop (light and dark) and phone. The
diagram is the owner's own: a Mermaid sequence diagram of an executor, a future and a driver thread.

| Feature | What came back | Changed because of it |
|---|---|---|
| Ask: Mermaid sequence into boxes and arrows | 5 to 8 s, one call, every message kept | Arrows between the same boxes lay on each other; a returning arrow ran through words; once every message became a box |
| Ask: then into a step-by-step drawing | 4 s, one call | First 49 s and drawn by hand, because a long name made the phone layout too wide to be allowed |
| Ask: "add a step where the executor is asleep", "make the captions shorter", "colour the driver thread red" | 7 to 9 s each, a version for each, with what changed in words | Adding a step was refused three times out of three before it was done through the list |
| Ask: an ask that takes something away | It says what is no longer shown | |
| A photo of a sketch: flow, sequence, chart with and without a scale, table, two on one page | 5 to 9 s; the right kind each time, figures off a scale marked "(estimated)" | The picture for the check was blank for a sequence; the block landed one paragraph low |
| A sketch sent with a chat message | A chart after the right paragraph, and a note that the text does not explain it yet | |
| `/chart` and `/step-by-step` with `@` a draft | 20 s to the first card, each after the paragraph it is about | The light model failed: the check refused its charts, and it drew the steps by hand |
| Reply to a passage | Answers that passage only | |
| Thumbs down, "Too long", made a rule | The next answer to the same question: two sentences instead of a page | The rule's first wording changed nothing |

## A whole post from one idea, run live 2026-12-25

"Timer wheels" went from one sentence to a finished draft in a throwaway copy, on a strong model. Plan, six sections with sources read
on the web, then changes asked for in the chat. The result reads as a post on a desktop and on a phone, and its three Rust programs build.

| Step | What came back | What got in the way first |
|---|---|---|
| Plan and write all of it | 5,700 words with code, nine drawings and four sources in about 9 minutes | The summary was cut inside a word; a section knew only the end of the one before it, so it wrote a stand-in for code that was there |
| "Use the real wheel there, as one code project, and write a new summary" | 5 steps, 69 s, 33 cents: `main.rs` beside the wheel of the earlier section, which builds and runs | Five steps and no change: a draft is longer than what the assistant is sent, and it had no way to read one section whole |
| "Add a drawing that plays: a cancelled timer stays in the heap" | 3 steps, 39 s, 30 cents: five steps of the heap, each a right heap | A number in a circle was crossed out by the lines that end there: tints were see-through |
| Eight more changes, one at a time | All right the first time, 1 to 5 steps, 4 to 25 cents each | |

What stays the author's: one `TODO: you` line asks for a measurement nobody but them can make.

## The writing check

Ten writing jobs, done by a real model and judged by rules, for every change to the assistant before it goes live. The jobs are in
`frontend/parity/live/writing/jobs.mjs`, the rules in `rules.mjs`, and the post they are asked about in `post.md`. **A fault
found by hand on a real model becomes a job here**, so it cannot come back unseen.

It uses the API with the same context the editor sends, approves every card, reads the draft afterwards and deletes it. A job is
tried twice, because a model may do a thing wrong once; a job that fails both times fails the check.

```sh
# from frontend/, with the API of a TEST database running: it writes the key into that database's settings
AI_KEY=… AI_PROVIDER=gemini AI_MODEL=… node parity/live/writing-check.mjs
ONLY="a drawing" TRIES=1 VERBOSE=1 …   # some jobs, once, with the answers
AT_ONCE=4 …                             # four at a time, for a key that allows it
```

In CI it is the job "Writing check on a real model". It runs when a change touches the assistant, on the key saved as the secret
`WRITING_CHECK_KEY`. The model stands in `ci.yml`; the variables `WRITING_CHECK_PROVIDER` and `WRITING_CHECK_MODEL` choose another.
Without a key, or when the provider does not answer, it says so and holds nothing up. The key should have a monthly cap at its
provider: a round costs about $1.50. Use a strong model there: a light one does seven of
the ten, and fails the same three each time (a program moved into another section, a program as a walkthrough, a whole article), so it
would stop changes that are right. Run it by hand on a light one to find what the site can make easier.

Those seven cost about $0.13 on the light model against $0.85 on the strong one, which is what the choice "Auto" in Settings > AI uses
(ADR 2026-12-25-light-model-for-small-work). To try the two as Auto splits the work, name the light one as well with `AI_LIGHT_MODEL`,
`AI_LIGHT_PROVIDER` and `AI_LIGHT_KEY`; the result says which model did each job. **Not run yet: it needs a key for each model.**

| Fault the first runs found (2026-12-25, light model) | What was behind it | Now |
|---|---|---|
| Eight steps to shorten one paragraph, and no change | The assistant could not read one section of a draft as it is written | `docs.read_section`; three steps |
| The wrong section named in an answer | The end of a long draft was sent without the heading it stands under | The heading is named where the draft goes on |
| A chart refused twice | A `:::` too many in the text of a block; then the reviewer called the post's own numbers invented, because it does not see the post | The site takes the extra line out; the reviewer may not fail what it was not shown |
| A drawing not found by its title | `docs.outline` named only the kinds of blocks | It gives their titles, and a section can be read by the title of a drawing in it |
| A whole section lost twice in one article | One bad `:::` block made the section fail | What has one repair is repaired; a figure that cannot be drawn leaves a `TODO:` line and the section stays |
| A summary of 162 characters | A model cannot count characters | The answer says how many it wrote and how many to cut |
| A program that says `mod wheel;` in one file | Seen only when run, and the site had no sandbox | Found without running it |
| A long program could not be replaced | A change may quote 4,000 characters, and the refusal said only "smaller" | The refusal names the way that needs no quote (`in_place`), and `docs.insert_demo` has it too |
| Four searches after an address with noise at its end | "Not a document address" and nothing else | The refusal names the part that is one |
| A step spent on opening tools that were open | The closed tools stood in a text | They are the only values `run.open_tools` takes |
| Runs lost when the provider was busy | It turned away one call in three; two retries, and five failures in a minute shut it out although it answered in between | Four retries over half a minute, and an answer clears the count |
| A walkthrough of one file called wrong | The rule against projects of one file forgot steps | Only without steps |
| The code project it was asked to put into the draft written out in the chat | Nothing told the assistant that its answer changed nothing | It is told, and puts it there |
| A program of the post refused as a code project, four times | It was taken for a new demo that has to prove itself, and the sentence that said how was wrong for a project | A program that stands in the post is not new; a project may end with `// Output:` too |
| A step past the end of its file in the draft | Only `docs.replace_text` let a broken block through | One check for every way into a draft |
| A table shown as a paragraph of bars | Four columns under three headings, which no check reports | Put right without asking again |

## Mocked runs and live runs

A change is only "live" when a real provider answered. Without a key (the cloud sandbox has none) two stand-ins are used,
and each says what it proves and what it cannot.

| Stand-in | How | Proves | Cannot show |
|---|---|---|---|
| Browser, mocked model | Playwright routes `**/api/admin/ai/availability` (every feature `ready`) and `**/api/admin/ai/compose` (answers `{markdown, diagnostics, repaired}` in the shape the card asks for, after a short delay); the lookup route is mocked the same way when a tool reads it | The card opens, the model's answer is parsed and checked, a bad part is dropped, the document changes once and Undo puts it back, and the layout | Whether a real model answers in the asked shape, how long it takes, what it costs |
| Backend, scripted model | `agent_testkit::ScriptedModel` driven by the real `Runtime` over the real contracts (`AgentDomains::owner_roster`), against Postgres: `tests/assistant_grammar_check.rs` | The tool is reachable from the owner's roster, its result reaches the model's next request, the run ends Done | What a real model decides to call, or says about the result |

The switch is the provider in Settings > AI: with a key and a feature on, the editor and the assistant call the model;
with none (or a feature off, or over its cap) the model is not available and callers fall back to rules or say so. A mock never replaces a live run in a tick: say "mocked model"
in the note, as the plan's ticks do.

### Flows never run live (mock only, 2026-12-23)

Each needs a pass with a real key before its box is called done in the live column above.

- "Rewrite to my voice" from the voice-drift check (Checks tab).
- A PDF on an assistant message, files with a model of OpenAI and Anthropic, and `media.add_attached` after "put this picture in the draft".
- The microphone with an OpenAI key, on an iPhone (Safari and the installed app), with names from the glossary.
- "Add a diagram for it" (three kinds from one paragraph, then the second look). "From a photo or a sketch" was run with drawn stand-ins for photos
  (handwriting, a tilted page, uneven light); real photos of a whiteboard, a timeline and one that shows nothing of the kind are still to do.
- Run no model at all, so nothing to run live: missing directive arguments, "Fix N directives", the style checks and
  the voice measurement.

## Rules that came out of it

- The instruction carries the task only. Anything that grows with the site or the draft (option lists, the draft, a
  catalogue) travels as data, outside the instruction.
- Every call that waits on a model has a budget under the gateway's 100 s (`REQUEST_BUDGET`, 85 s) and says so in words.
- A "Test connection" style call must allow for thinking tokens.
