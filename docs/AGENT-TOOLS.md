# What the assistant can use

Written by a test from the code: do not edit it by hand, run `just agent-docs`. How to work with the assistant is in [AGENT-GUIDE.md](AGENT-GUIDE.md).

## Tools

120 tools in 34 packs. A pack or a single tool can be switched off in Settings, Packs and agents. None publishes, deletes or sends without a yes. "After outside text" means: alone, unless the run has read words the owner did not write. With "Turn on and tell me" switched on in Settings, AI, changes to preferences are made without a card and listed with Undo.

### `admin`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `admin.find` | Lists the admin reads that match a few words (drafts, analytics, series, ideas, comments, newsletter, health, deploys, settings and more), each with its name and parameters | no |  |
| `admin.read` | Runs one admin read by the name admin.find gave, with its parameters, and returns what the admin page would show | no |  |

### `artifacts`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `artifacts.read` | Read part of a result that was too long to show | no | yes |

### `backup`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `backup.run` | Proposes running the content backup now, which writes every post and setting to the backup repository | every time |  |

### `calendar`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `calendar.move_post` | Proposes moving a post that is already scheduled to another time slot; pick a time from admin.read calendar.slots | every time |  |
| `calendar.set_due` | Proposes setting a draft's due date on the Calendar (when it should be ready), or clearing it with null | every time |  |

### `code`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `code.list_blocks` | Lists the code blocks and code projects of a document with the number `code.run_block` takes, the line each starts on, its language and whether readers can run it | no |  |
| `code.run_block` | Runs one code block or project of a document in the sandbox (Rust, Python, JavaScript, Go, shell; no network, standard library only) and says whether it passes: a clean exit twice with the same output, the output the post states, and any tests it holds | no |  |
| `code.rust_bench` | Times a Rust program in the sandbox: it builds with optimisations and runs five times in each of two separate containers, and answers with the range, each container's median, `steady` or `noisy`, and the machine | no |  |
| `code.rust_check` | Checks one Rust snippet in the sandbox (no network, std only). `check` is `compile` (does it type-check; errors and warnings with line, column, the offending source line and the compiler's own label), `clippy` (lints), `format` (would rustfmt change it, with the diff) or `miri` (runs it in an interpreter that stops at undefined behaviour, a data race or a leak; for a snippet with `unsafe`, raw pointers or threads that share memory) | no |  |

### `docs`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `docs.add_change_note` | Proposes a change note under a PUBLISHED post: one short, dated line telling readers what changed (for example "Added a section on checkpoints") | every time |  |
| `docs.animate_diagram` | Makes the `:::flow` or `:::diagram` that holds `quote` something the reader plays or steps through, one frame per step (steps marked `with_previous` share the frame before) | every time |  |
| `docs.append_text` | Writes new Markdown at the end of a document, and the first text of an empty draft | every time, except in Auto |  |
| `docs.change_diagram` | Changes parts of the `:::flow` that holds `quote` by small edits (add, rename or remove a box, connect or relabel an arrow, set the steps), and lays it out again | every time |  |
| `docs.check` | Checks a saved document by rule, or a change to it before you propose it: broken ::: blocks, images and figures with no text, headings that skip a level, motion with no still version, colours and labels some readers cannot see, anything wider than a phone | no |  |
| `docs.delete` | Proposes deleting a document, whatever its status | every time |  |
| `docs.duplicate` | Proposes copying a document into a new draft with a `-copy` address | every time, except in Auto |  |
| `docs.insert_block` | Adds a `:::` directive block, such as a callout, a table of tabs or a timeline, or a `code` block, after the block that holds `after` | every time |  |
| `docs.insert_demo` | Adds a runnable demo (a code block readers can press Run on) after the block that holds `after` | every time |  |
| `docs.insert_diagram` | Draws a diagram from nodes and edges and adds it, as a `:::flow` or a `:::step-by-step`, after the block that holds `after` | every time |  |
| `docs.move_block` | Moves the block that holds `quote` to just after (or before) the block that holds `anchor` | every time |  |
| `docs.offer_covers` | Gives a post a drawn cover: shows the owner a card with three drawings picked by what the post is about, where they see each one on the post, ask for three others and press the one to use | no |  |
| `docs.outline` | Lists a document's headings in order with their level, line and the words under each, so a long draft can be read by its shape before any of it is read in full | no |  |
| `docs.passages` | Finds the passages that answer a question in everything the owner has written, drafts and scheduled posts included, by its words and its meaning | no |  |
| `docs.propose_replace_everywhere` | Looks for the same words in the text of every post, wiki page and note, and leaves one suggestion per line that says them in the owner's inbox | no |  |
| `docs.propose_replace_text` | Leaves a proposal to change one passage in the owner's inbox and goes on: nothing is changed, no card is shown and you do not wait | no |  |
| `docs.read_section` | Reads one section of a document as it is written: every word, all of its code (a code project with its files) and the source of its figures | no |  |
| `docs.remove_change_note` | Proposes removing a change note from a published post | every time |  |
| `docs.replace_text` | Proposes changing one passage: the exact words to replace and what to put there | every time, except in Auto |  |
| `docs.review` | One report on a document before it is published: opens the page behind each cited claim and compares what it says, puts its figures next to the owner's other posts and shows both sentences where they differ, runs its runnable code, and applies the rules of docs.check | no |  |
| `docs.set_directive_args` | Changes the arguments on the opening line of the directive that holds `quote`, keeping its name and what is inside it | every time |  |
| `docs.set_metadata` | Proposes a document's title (up to 200 characters), summary (up to 160, where search results cut it), tags (up to 12, lower case) and the alt text of its images, in one change the owner sees before and after and must allow | every time |  |
| `docs.set_social` | Proposes a post's social card, the image that shows when its link is shared: the layout (title, diagram or quote), an optional shorter title (at most 120 characters) and, for the quote layout, the line to quote (at most 280) | every time |  |
| `docs.set_status` | Proposes publishing a document now, scheduling it for a time, or moving it back to a draft, leaving its content as it is | every time |  |
| `docs.split_section` | Starts a new section at the block that holds `quote`, with a heading just before it | every time |  |
| `docs.start_draft` | Proposes a new draft: its title, and if you have them a summary, a first text in Markdown, a topic and tags | every time |  |
| `docs.wrap_in_directive` | Wraps the block that holds `quote` in a directive such as a callout or an aside | every time |  |

### `drafting`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `drafting.offer` | Offers to write a whole article, series or set of wiki pages from the owner's idea | no |  |
| `drafting.suggest` | Passes the owner's suggestion about the piece being planned or written ("drop part 5", "more on vacuum", "less academic") to it | after outside text |  |

### `editor`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `editor.audit_access` | Lists the accessibility and motion problems in a draft by the editor's own rules: a figure or image with no text alternative, motion with no reduced-motion path or no way to stop it, anything that can flash, colour literals, and labels too faint to read in some theme | no |  |
| `editor.describe_directive` | Reads the registry's entry for one `:::` directive: what it is for, its arguments in order, its children, what it needs for accessibility and a working example | no |  |
| `editor.run_tool` | Runs one of the editor's built-in writing tools on a passage of a draft, as the owner's own Tools menu would: rewrite (Rewrite); shorten (Shorten); expand (Expand); fix-tone (Fix tone); draft-section (Draft this section); continue (Continue from the last paragraph); add-example (Add an example); clarity-pass (Clarity pass); style-pass (Style pass); consistency (Consistency); expand-paragraph (Expand the paragraph); explain-simply (Explain it more simply); to-callout (Turn it into a callout); diagram-for (Add a diagram for it); define-term (Define this term); outline-under (Outline under it); draft-under (Draft the section); transition (Transition); explain-code (Explain it line by line); add-test (Add a test); add-benchmark (Write a benchmark); code-variants (Show two variants in tabs); state-matrix (Missing states and edge cases); complexity-note (Add a complexity note); command-explainer (Explain the command); regex-explainer (Explain the regular expression); types-diagram (Types to diagram); version-stamp (Version stamp); error-decoder (Error decoder); write-before (Write the paragraph before it); list-steps (Turn it into numbered steps); list-matrix (Turn it into a table); list-cards (Turn it into cards); table-summary (Summarise the table); table-matrix (Style it as a matrix); write-after (Write the next paragraph); cite-this (Cite this); title-lab (Title and hook lab); tldr (TL;DR); make-visual (Make it visual); make-post-visual (Make the whole post visual); repurpose (One post, four channels); clean-svg (Clean this SVG); animate-diagram (Animate this diagram); visual-pass (Visual pass); split-series (Split into a series) | no |  |

### `github`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `github.sync` | Proposes sending the published posts to the GitHub mirror now; it makes a commit only when something changed | every time |  |

### `glossary`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `glossary.add` | Proposes defining a new term in the site's glossary | every time |  |
| `glossary.delete` | Proposes deleting a term from the glossary | every time |  |
| `glossary.update` | Proposes changing a glossary term: name the term as it is now, and send only what to change (a new definition, or `new_term` to rename it) | every time |  |

### `grammar`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `grammar.add_word` | Proposes adding a word to the owner's dictionary, so the grammar checker stops marking it as a mistake | every time |  |
| `grammar.check` | Runs the writing checker (grammar, spelling, repeated words) on a passage, with the owner's dictionary and rules applied, and lists each issue with the exact words, a message and a suggested fix | no |  |
| `grammar.remove_word` | Proposes removing a word from the owner's dictionary, so the checker marks it again | every time |  |
| `grammar.set_rule` | Proposes switching one of the grammar checker's rules on or off | every time |  |

### `guestbook`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `guestbook.approve` | Proposes approving a guestbook note, so it shows on the public guestbook | every time |  |
| `guestbook.delete` | Proposes deleting a guestbook note | every time |  |

### `ideas`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `ideas.add` | Proposes adding an idea to the owner's ideas lane (the calendar's backlog) | every time, except in Auto |  |
| `ideas.delete` | Proposes deleting an idea from the calendar's ideas lane | every time |  |
| `ideas.make_draft` | Proposes turning an idea from the ideas lane into an empty draft titled after it (look at admin.read ideas.list for the id) | every time, except in Auto |  |
| `ideas.update` | Proposes changing an idea on the ideas lane: send its id (from admin.read ideas.list) and only the fields to change | every time, except in Auto |  |

### `interview`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `interview.write_section` | Writes one section of a post from an interview | no |  |

### `journal`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `journal.recent` | Lists the changes you made to the site lately, newest first: which tool, which item, when, and whether the change still stands or was undone | no |  |

### `library`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `library.save_view` | Proposes saving a Library filter under a name (status, search text and sort), or changing the one with that name; send only what changes | every time |  |

### `lookup`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `lookup.advisories` | Lists the known security advisories (OSV.dev) for one release of a Rust crate or npm package, each with its id, the releases that fix it and a link | no |  |
| `lookup.browser_support` | Says whether a web platform feature (a CSS property, an HTML element, a JavaScript API) is Baseline: widely available, newly available or limited, since when, and the first Chrome, Edge, Firefox and Safari release that shipped it | no |  |
| `lookup.docs` | Looks up one API item in its own documentation: how it is declared, and whether it is deprecated | no |  |
| `lookup.package` | Looks up a Rust crate or npm package in its registry: the version, whether it is yanked or deprecated, the oldest Rust or Node it needs, the licence and where its documentation is | no |  |
| `lookup.paper` | Looks up a paper by its arXiv number (2401.01234) or DOI (10.1145/…): title, authors and a clean address, the same answer the editor's Find in draft gives | no |  |

### `media`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `media.add_attached` | Proposes copying a picture the owner attached to this conversation into the media library, and answers with its address, ready for ![alt text](address) in a draft | every time |  |
| `media.delete` | Proposes removing a file nothing uses from the media library | every time |  |

### `memory`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `memory.remember` | Proposes keeping a short note in the owner's memory, for example a preference about how they write or a fact about the blog | every time |  |
| `memory.review` | Looks through the owner's saved memories for ones worth tidying and changes nothing: notes that say the same thing (the one to keep is named) and notes not recalled for 90 days | no |  |
| `memory.search_conversations` | Searches the owner's past conversations with you and what saved routines answered, for what was asked and decided before: "what did we say about the newsletter cadence" | no |  |

### `newsletter`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `newsletter.send_test` | Proposes sending a test copy of a newsletter mail (new-post, confirm or digest) to the owner's own address; nobody else gets it | every time |  |

### `notifications`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `notifications.mark_read` | Proposes marking notifications read: the ones named in `ids`, or every unread one among the newest 50 when no ids are given | every time |  |

### `redirects`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `redirects.delete` | Proposes removing a redirect you added by hand, so its old address stops working | every time |  |
| `redirects.set` | Proposes a permanent redirect from an old site path to a new one (or changes where an existing one points) | every time |  |

### `research`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `research.ask` | Hands a question that needs reading across the published posts to a helper, which looks through the site and sends back only its answer | no |  |

### `reviews`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `reviews.create_link` | Proposes a private review link to a draft: a reviewer who has the link can read it, or read and comment, until it expires | every time |  |
| `reviews.reply` | Proposes a reply to a reviewer's comment on a draft, shown in the same thread under the site's name | every time |  |
| `reviews.resolve_comment` | Proposes marking a reviewer's comment on a draft resolved (or open again) | every time |  |
| `reviews.revoke_link` | Proposes closing a review link early, so the reviewers' address stops working | every time |  |

### `run`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `run.notes.get` | Reads this run's notes: all of them, or one by its key | no |  |
| `run.notes.set` | Keeps a note for this run, outside the conversation: a finding, a list of what is done and what is left, a decision to hold to | no |  |
| `run.open_tools` | More tools you have but are not shown in full | no |  |

### `sample`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `sample.set_shown` | Proposes showing or hiding the built-in sample content (demo posts, wiki pages and activity) | every time |  |

### `series`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `series.create` | Proposes starting a new, empty series | every time |  |
| `series.delete` | Proposes deleting a series that has no parts left | every time |  |
| `series.from_template` | Proposes starting a series from one of the built-in templates: the series and one empty, labelled draft per part | every time, except in Auto |  |
| `series.set_parts` | Proposes which posts are the parts of a series and in what order: send every part after the change, in reading order (adding, removing, reordering and moving a post from another series are all this) | every time |  |
| `series.update` | Proposes changing a series' name, description, status, planned parts, completion note or outcome cards: send its address and only the fields to change | every time |  |

### `servers`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `servers.suggest` | Suggests an outside tool server (MCP) the owner could connect, such as one that searches papers | every time |  |

### `settings`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `settings.set_digest` | Proposes the newsletter digest: whether sign-up offers it in place of one email per post, and how often it is sent | every time |  |
| `settings.set_featured` | Proposes the articles Home features, in order: the whole list of slugs (at most 12, each once) | every time |  |
| `settings.set_fonts` | Proposes the site's fonts: the body font, the code font, and whether code ligatures show | every time |  |
| `settings.set_layout` | Proposes the page widths, in pixels: the reading column (560 to 960), the index pages (960 to 1600, or null for the full window), the left rail (240 to 440), the right rail (240 to 400), and which rails a post page shows | every time |  |
| `settings.set_navigation` | Proposes the header: which areas it offers, in what order, under what label, and which controls it shows. `areas` is the whole list (every area exactly once; turn one off with enabled false instead of leaving it out); `widgets` takes only the controls that change | every time |  |
| `settings.set_notice` | Proposes the notice bar above every public page: its words, its tone, when it goes away by itself, and whether it shows | every time |  |
| `settings.set_profile` | Proposes the site's identity: brand name, tagline, logo and favicon addresses, social links and whether each shows, whether comments are on, and the GitHub repository whose Discussions the Library lists | every time |  |
| `settings.set_search` | Proposes the rules of the readers' search: words that also find another word, pages that come first for a query, and which kinds of page are searched. `synonyms` and `pins` are whole lists: read the ones there are first (admin.read settings.search) and send them with yours added | every time |  |
| `settings.set_theme` | Proposes the site's colour themes: the mode a first-time visitor opens it in, the family and accent they see in dark and in light mode, the families the header's picker offers, and whether the multicolour accent words animate | every time |  |
| `settings.set_topic` | Proposes changing one topic, or adding one, by its key (lowercase, hyphenated) | every time |  |
| `settings.set_writing_goal` | Proposes the owner's writing goal: how many posts a month (1 to 31) | every time |  |

### `site`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `site.list_recent` | Lists published posts, newest first, with title, slug, kind, publish date, summary and tags | no | yes |
| `site.passages` | Finds the passages of published pages that answer a question, by its words and its meaning | no | yes |
| `site.search` | Keyword search over published content, ranked by relevance | no | yes |

### `skills`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `skills.load` | Read a skill: written guidance for one kind of task, named in the system prompt | no |  |

### `tags`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `tags.merge` | Proposes renaming a tag, or merging several tags into one, on every document that carries them (drafts and published posts alike; the old spellings keep working as links) | every time |  |
| `tags.remove` | Proposes taking tags off every document that carries them | every time |  |

### `ui`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `ui.close_panels` | Closes both side panels so the draft has the whole screen | no |  |
| `ui.fill_field` | Types a value into one field of the form on the open admin page | no |  |
| `ui.find` | Opens the editor's Find panel with these words in it, so the owner sees every match | no |  |
| `ui.go_to_heading` | Puts the cursor at a heading of the open draft and scrolls it into view | no |  |
| `ui.move_view` | Moves Outline, Checks or AI to the left or the right panel in this browser | no |  |
| `ui.open_page` | Takes the owner to another page of the admin area | no |  |
| `ui.open_panel` | Opens one of the editor's panels: files, outline, find, history, block, document, checks, ai, tools or start (only while Start a post is open) | no |  |
| `ui.select_rows` | Ticks these rows of the list on the open admin page and unticks the others, so the owner can use the page's own buttons on them | no |  |
| `ui.set_filter` | Sets one filter, the search or the sort of the list on the open admin page, as the owner would. ui.snapshot names the filters and their choices | no |  |
| `ui.set_grammar` | Turns the editor's grammar and style underlines on or off | no |  |
| `ui.set_preview` | Shows the draft as readers would see it, or goes back to editing | no |  |
| `ui.set_typewriter` | Turns the editor's typewriter mode (the line being written stays centred, the rest dims) on or off in this browser | no |  |
| `ui.set_view` | Shows the open draft as the visual page or as its Markdown | no |  |
| `ui.snapshot` | What the owner has open right now: the page's address and kind, its title, the words they have selected and the page's own text (the whole Markdown of a draft in the editor; what is on screen on other pages, cut when long) | no |  |

### `web`

| Tool | What it does | Asks you | Readers' helper |
|---|---|---|---|
| `web.research` | Sends a question to a helper that searches the web, reads pages and compares them, and sends back an answer with findings, exact quotes and the pages they are on | after outside text |  |

## Blocks

29 blocks a post can hold. The form and an example of each are in the editor's Insert menu, and the assistant reads them with `editor.describe_directive`.

| Block | What it is | Arguments | Holds |
|---|---|---|---|
| `:::callout` | A highlighted box with a title, tinted by a tone | tone (note, info, tip, warn, danger, success, optional); title (quoted words, optional) |  |
| `:::aside` | A short note in a character's voice, with an emoji avatar | emoji (a word); name (quoted words) |  |
| `:::quote` | A pull quote with an attribution | attribution (quoted words, optional) |  |
| `:::details` | A section collapsed until the reader opens it | summary (quoted words) |  |
| `:::section` | A small label above a group of blocks | label (the rest of the line) |  |
| `:::flow` | Boxes joined by arrows, written one to a line and laid out by the site for a wide screen and for a phone | caption (quoted words); follow (the word follow, or nothing, optional) |  |
| `:::diagram` | A still picture drawn by hand as SVG, in the site's colours | caption (quoted words, optional) |  |
| `:::safe-svg` | An SVG from elsewhere, with scripts, links and embedded content taken out | caption (quoted words, optional) |  |
| `:::step-by-step` | A drawing told in steps: one picture and one caption at a time, with Back, Next and Play | wide (the word wide, or nothing, optional) | `step` |
| `:::mermaid` | One still picture drawn from Mermaid text: a sequence diagram, a state diagram or another kind Mermaid has |  |  |
| `:::chart` | A bar chart drawn from a table of numbers | title (quoted words); unit (a word, optional); better (lower, higher, optional) |  |
| `:::memory` | A struct's fields drawn byte by byte, with offsets, padding and size worked out from the types | caption (quoted words, optional) |  |
| `:::explore` | Sliders a reader moves, with dots, computed numbers and a verdict that follow from them | title (quoted words) |  |
| `:::toy` | A small working page the reader plays with: HTML, CSS and JavaScript in a sealed frame | title (quoted words) |  |
| `:::math` | A formula on a line of its own, in LaTeX |  |  |
| `:::trace` | A recorded run of the assistant that readers step through | hash (a word); caption (quoted words, optional) |  |
| `:::codebase` | A small program as files in tabs, with an optional walkthrough | title (quoted words, optional) | `step` |
| `:::timeline` | Dated entries down a vertical line, newest first |  |  |
| `:::steps` | Instructions in numbered steps, each with room for text, code and pictures |  | `step` |
| `:::tabs` | Versions of one thing, in tabs or side by side | side-by-side (the word side-by-side, or nothing, optional) | `tab`, `concept` |
| `:::link-card` | One link as a card: its title, a line about it and its site | address (quoted words); title (quoted words) |  |
| `:::accordion` | The numbered phases of a build, each opening to its decisions | phase (a number); title (quoted words); subtitle (quoted words, optional); colour (blue, teal, green, purple, amber, pink, optional); open (the word open, or nothing, optional) | `decision` |
| `:::signals` | A grid of design decisions with the reason for each |  | `signal` |
| `:::meta-pills` | Small label and value pills |  |  |
| `:::icon-cards` | A stack of cards, each with an icon, a title and a description | accent (the word accent, or nothing, optional) |  |
| `:::matrix` | A table in a frame: options against criteria, or who talks to whom |  |  |
| `:::grid` | A coverage grid of short item and description pairs |  | `gitem` |
| `:::stack` | A grid of tools and the job each does |  |  |
| `:::cards` | A grid of cards, one per service or bounded context |  | `card` |
