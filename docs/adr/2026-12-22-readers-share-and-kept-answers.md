# Readers get their own share of the monthly cap, and an answer already given is given again

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The readers' helper spent from the owner's monthly cap. A busy day of readers could therefore stop the owner's own assistant.

## Decision
- `guest_monthly_percent` (default 25, 1 to 100) is the part of the cap that readers may use. When it is reached only the readers' helper stops. With no cap set there is no share to reach.
- `agent_guest_answers` keeps an answer for 7 days. Its key is a hash of the instructions, the model, the page being read, a fingerprint of everything published, and the question in lower case with its spaces evened out. Publishing anything therefore ends every kept answer. The question itself is not stored.
- A reader's question carries no earlier turns, so nothing said before it can change the answer.
- One browser tab may ask 30 questions in 24 hours, beside the limits per address that were there.

## Why
A tab's id comes from the browser and can be changed, so it is counted under the address and never replaces the limit on the address. The default of 25% changes what production does today, where readers had no share of their own; the owner can set it to 100 to have that back.
