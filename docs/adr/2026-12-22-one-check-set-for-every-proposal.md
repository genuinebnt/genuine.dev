# Every proposal is held to one set of rules, over the whole document

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The verifier's rules read a proposal's own words. A heading level, or a block whose last line was replaced, is only wrong next
to the text around it, and contrast, motion and width were checked in the editor but not on the assistant's cards.

## Decision
- `render::access::added_problems` and `render::lint::added_issues` say what a change from one text to another would add, and
  `verify::document_findings` joins them. What was already wrong is not the change's fault.
- `agent_ports::Tool` gains `review`: findings on a change that could be made. The runtime asks it before the verifier, and its
  findings take the same path: back to the model at most twice, then shown open on the card. `docs.replace_text`,
  `docs.append_text` and every block tool answer it with the whole document before and after.
- A proposal left in the inbox has no repair rounds, so one that breaks a `:::` block is refused with the reason.
- `docs.check` runs the same rules on a saved document or on a change before it is proposed. The reviewer agent has it.
- The audit has a rule for width (WCAG 1.4.10): a drawing with a fixed width and no viewBox, or a width in pixels past 320
  with nothing to let it shrink. It is an audit rule, so Checks and the composer card show it with no new screen.
- The composer audits its answer in place in the draft, so a heading level that does not fit is on the card.

## Why
- `preflight` refuses what cannot be done. Contrast or width may be what the owner asked for, so those are findings, which end
  on the card, and not refusals.
- Rejected: a table of tool names in the verifier. The tool already knows how to work out its change.
- Out of reach: computed styles. An axe pass in a browser stays with §34 P6.
