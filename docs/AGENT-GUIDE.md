# Using the assistant

For the owner, day to day. Running and repairing it is in [AGENT-OPS.md](AGENT-OPS.md); every tool and `:::` block it can use is listed in
[AGENT-TOOLS.md](AGENT-TOOLS.md), every setting in [SETTINGS.md](SETTINGS.md).

## Where it is

- **Beside any admin page:** the ✦ button, or ⌘⇧A. It knows which page and which post you have open. It can float, dock, or open as a page.
- **On its own page:** `/admin/assistant`, with every conversation, the routine buttons, the inbox and the memory.
- **In the editor:** the AI tab, the block menu and "Ask AI" on a drawing.
- **For readers:** the companion on articles. It is another agent with its own short tool list, off until you switch it on, and it can only read what is
  published.

## Modes

Pick one under the message box; it holds until you change it.

| Mode | What it may do |
|---|---|
| Ask | Reads and answers. It cannot suggest a change. |
| Edit | Suggests changes as cards. Nothing applies until you press Accept. This is the usual mode. |
| Auto | Applies changes to drafts and ideas by itself, each with Undo. Everything else still shows a card. |
| Interview (`/interview`) | Asks one question at a time and writes only from your answers. |

Publishing, scheduling, deleting, sending a test mail or running a backup is always a card, in every mode: it happens when you press Accept and never before. It cannot deploy.
"Turn on and tell me" (Settings, AI, Permissions; off at first) lets it change preferences such as fonts and layout without a card, each with Undo.

It asks more often after it has read something you did not write: a web page, an attached file, a comment, an imported draft. That is on purpose, because
such text can contain instructions. A new chat starts clean.

## Accept, Reject, Undo

- A card shows the change as a diff, a drawing or a demo as it will look, and what the checks found. **Accept** writes it, **Reject** leaves your text alone,
  **Try again** asks for another version.
- **What changed**, under an answer, lists everything the run did. Each line has Undo; "Undo to here" and "Undo run" take back several. Undo refuses,
  and says why, when you have edited the same passage since. Undo is kept 30 days unless you change it in Settings, AI, Permissions.
- When it has read words you did not write (a web page, a comment, a file), the suggestion says so and names each one. No line means it used only your own.
- Suggestions you did not answer wait in the **inbox**.

## Commands and keys

Type `/` at the start of a line for the list and `@` for one of your posts.

| Command | Does |
|---|---|
| `/ask`, `/edit`, `/auto`, `/interview` | Switches the mode |
| `/plan`, `/review`, `/links`, `/recap` | Starts a common request; the editor has its own `/review`, for the open draft |
| `/remember` | Keeps something for later conversations |
| `/run` | Runs one of your workflows |
| `/attach`, `/speak` | Adds a file; says it instead of typing |
| `/pin`, `/export`, `/new`, `/history` | Pins or downloads the conversation, starts another, or lists them |
| `/pin-answer` | Puts the last question and its answer on your home as a card, to ask it again there |
| `/pause`, `/resume`, `/stop` | Holds the conversation, lets it go on, or ends the answer |
| `/copy`, `/archive`, `/delete` | Goes on in a copy, or puts the conversation away; both of the last two have Undo |

Everything ⌘K can do works here too, once you type some of its name: `/calendar`, `/settings-topics`, `/publish` in the editor.

While an answer is being written, a new message is added to that answer; ⌥↵ queues it for afterwards. **Stop** keeps what is already there.

It works on four requests at once. A message sent while all four are going waits its turn and starts by itself; also when you close the tab; **Cancel** takes it out of the line. In the list of conversations, **Pause** holds one and **Make a copy** goes on from the same point in a second one. Where a question was asked more than one way, **Compare** beside `‹ 1 / 2 ›` shows two of the ways next to each other and marks what differs; **Go on with this one** picks one, and the other is kept.

## What it remembers

`/admin/assistant/memory` holds its notes, for everything or for one post or series: "Where it counts", beside Remember, offers the post you edited last and its series. A note it wants to keep waits for your Approve. "This was wrong" under an
answer can keep your correction as a note. **Clear…** on a conversation removes its messages, notes or run logs, with 30 days to change your mind.

## Workflows and insights

- **Workflows** (Settings, Workflows) are saved routines: by hand, on a schedule, on an event, when a post goes quiet, or when a number crosses a line. "Describe it" drafts one from
  a sentence. A routine that fails three times in a row switches itself off and says so.
- **Insights** are found by code, not by the model: things worth a look on Articles, the Library, the editor and the admin home. Each has one action, Why, Snooze and
  Dismiss; dismissing teaches it. Settings, Insights chooses which checks run.

## What it costs

Settings, AI, Overview shows what each feature and each agent spent this month, from the provider's own token counts. The monthly cap is $10 unless you change it. At the
cap every AI control says so and stops, and a paused run goes on once there is budget. Readers can use at most 25% of the cap. A finished answer shows its steps, time and cost.

## When something is wrong

| You see | Look at |
|---|---|
| Answers too long, too plain, without drawings | Press the thumbs down and the reason, then "Do this from now on". The rule is a note on the Memory page. |
| A wrong answer | Open its progress line to see what it read. Press the thumbs down, then "This was wrong": the question is kept in Settings, AI, with "Ask it again". Three runs in a month that end the same way become a test case in Settings, AI. |
| An answer that went just right, or just wrong, and must not change unnoticed | Under the answer, press More, then "Save as a test". Settings, AI plays every saved run again with its recorded answers and today's rules, and says what goes another way. It costs nothing and changes nothing. |
| To clear an error, a plan or a waiting change off the screen | Press the cross on it. Closing answers nothing and applies nothing. "Undo" brings it back for a few seconds; after that a plan or a waiting change stays as one line you can open, and a change is still in the waiting list. |
| It says it is stopped or slow | The message names the cause and has a button for it. Settings, AI, Overview shows what is running and what was held back. |
| It cannot find a tool | Settings, Packs and agents: the pack or the tool may be switched off. |
| It says it cannot do something it has a tool for | The tool may be closed: a step shows the common tools and names the others (`run.open_tools`). Switch `run.open_tools` off to show every tool in every step; each step then costs about two and a half times as much |
| It changed something you did not want | What changed, then Undo run. |
| You want it all to stop | Settings, AI, "Assistant for you" off. See [AGENT-OPS.md](AGENT-OPS.md). |

## Can the assistant build this?

The line is fixed: data the app already understands is added with your approval, code goes through a pull request and CI, and the running app is never edited.

<!-- ladder: written by `just agent-docs` -->
| | What it adds | What you approve | How it is undone |
|---|---|---|---|
| 1 | Workflow or recipe | Preview and a dry run | Previous version |
| 2 | Skill, prompt, instruction | Preview and diff | Previous version, 30 days |
| 3 | Toolset, over tools it may already use | Permission summary | Previous version |
| 4 | AgentSpec (cannot raise its own limits) | Spec checks, eval status | Previous version |
| 5 | Custom block :::x-… | Two-theme and phone preview | Previous version |
| 6 | Domain pack, data part | Preview, eval run, permissions | Turn the pack off |
| 7 | Anything that needs code | The pull request | Revert the pull request |
| 8 | Found on the web: plugin, skill, server | Domain, licence, each tool one by one | Unmount, one click |
| 9 | Sandboxed tool it wrote (WASM) | An admin's yes after code, capabilities and tests | Turn off, delete |
<!-- /ladder -->

Never, on any rung: publish, schedule, delete or send without your yes; deploy; edit the running app; raise its own limits; install or run downloaded code in the API; follow
instructions found on a web page.

Not every rung is built. `/admin/extend` shows the state of each one on this site. Today a custom block (5), the assistant writing its own sandboxed tool (9) and
running something found on the web (8) are not built; a change that needs code (7) stops at the written brief.
