# A step shows the tools it needs

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
A tool's description and argument schema go out again with every model call. The owner's assistant has over a hundred tools, so
definitions were four fifths of a step of about 24,000 tokens. A free Gemini key allows 250,000 tokens a minute, which about ten such
steps use up, and 15 calls a minute. The owner asked for lighter steps after the live trial; `tools.find` and toolsets by group had
been dropped the day before.

## Decision
- The host names the tools every step shows (`infra::agent::at_hand`). The rest are closed: named in the description of
  `run.open_tools`, and shown in full from the step after they are opened (`agent_runtime::open_tools`).
- The question opens tools too. A closed tool whose name shares a telling word with it ("redirect", "glossary", "due") is open from
  the first step, six at most.
- What is open is worked out from the conversation each time, never stored.
- Opening is about what is shown. The policy still judges every call, also of a tool that was only named.
- A name is matched without regard to its separators, and an open tool leaves the opener's list.

## Why
- Toolsets by group make the owner or a router pick a group first, and an ask that spans two groups fails. Names of all tools cost
  about 700 tokens and leave the choice to the model that has read the question.
- Opening costs a model call, and calls are counted too. That is why common tools stay at hand and the question's own words open what
  they can. A second model that picks the tools would cost the call it is meant to save.
- Keeping what is open in the run's state would need a migration and a rule for resumed runs. The conversation already holds it.
- Tools are put in the order at hand, opened, opener, so a provider's prompt cache keeps the longest part it can.

## Consequences
- A new tool is closed until it is named in `at_hand.rs`; its name is what the model and the question find it by, so it has to say
  what the tool does.
- An ask whose words match no name, or one written in another language, costs one more step.
- With `run.open_tools` switched off, or on for a share of runs, every step shows every tool, as before.
