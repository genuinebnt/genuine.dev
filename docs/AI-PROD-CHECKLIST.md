# AI checks on production

Run after a deploy, signed in as the owner. About ten minutes; costs a few cents.

**0. Connection** — Settings → AI → Models → **Test connection**. Expect "connected · N ms" and a line saying the model answered. A failure shows the reason in red under the key field (provider rejected the key, rate limit, or the month's budget is spent). Nothing below works until this passes.

**1. The gate** — Settings → AI → Where it helps.
- Switch **Draft replies** off. Open Comments or Guestbook: "Draft a reply" is greyed, hover shows "switched off in Settings → AI". Switch it on again: it enables within 30 s or on window focus.
- Set the monthly cap to $0: every Ask AI control greys with the budget message; the ⌘K "Ask" tab is disabled. Restore the cap.
- (Optional) clear the key: controls say "No AI provider is set up". Re-enter it and test again.

**2. Reading companion** (public, off until switched on) — switch **Reading companion** on, open a post signed out: ask a question, press TL;DR, select a passage and Explain. Answers stream and cite sections. Switch it off: the AI parts disappear, the rest of the pill stays.

**3. Editor assists** — open a draft: select text and rewrite it (diff to accept); AI tab → Title and hook lab, Suggest an outline, Continue writing (Draft), Tighten this section (Revise); add an image and write alt text; suggest tags.

**4. Cover generation** — Document tab → cover: "Generate from the article" proposes a motif with a reason; Regenerate gives another; Use this applies it.

**5. Other places** — ⌘K → Ask: a question answers with sources. Analytics → Ask your analytics, and "Explain the trend". Library: the "This week" card. Comments/Guestbook: Draft a reply, edit, Copy.

**6. Usage** — Analytics → AI → Log has a line for each call under its feature, and the month's spend in Settings → AI matches the hint in the tooltips.

Anything that fails: note the control and the message shown.
