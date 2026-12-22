# The web is read by a separate run that has nothing to lose

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The owner wants the assistant to research and browse the web. A page can be written to steer whoever reads it, and the
owner's run can see drafts, analytics and settings and can propose changes. Reading (`web.open`) and sending (a search
phrase or an address is text that leaves the server) in that same run is the classic way private text gets out. The policy
already refuses `External` tools once a run has read outside text, which would also stop the second search of any research.

## Decision
- The owner's run has one tool, `web.research {question, urls?, depth?}`. It starts a helper run and returns its report.
- The helper runs under a third audience, `researcher` (`assistant::Audience`), whose roster is built from the contracts
  like the others and holds `web.search`, `web.open` and `web.keep`, all `Read` and T0. It has no other tool, no memory, no
  page context and no notes: its context is its own prompt and the question.
- A `Desk` (`web_pack/desk.rs`) holds what the helper may still do and has done. An address is opened only when it came from
  the question, a search result or a link on an opened page. A finding is kept only when its quote is on the page, and in
  the page's own characters. The answer is rid of links to pages that were not opened.
- The report is outside text. `web.research` is `owner_when_tainted`: the first question goes at once, a later one shows the
  Allow card with its words, because by then a page may be the one asking.
- Every page goes through the hardened link checker (ADR 094) and the owner's list of sites to skip, before and after
  redirects. Searches count against their own daily limit; the helper's money and time come out of the asking run's, its
  tokens do not, since they never enter that run's context.
- Search is Brave or Tavily with the owner's key, already supported for references, and keyless indexes otherwise.

## Why
- The helper can be fooled; that must not matter. With nothing private in its context and no way to write an address of its
  own, what a page can still do is waste a few searches or bend the answer, and the answer comes with quotes that were checked.
- `Read` and not `External`: the tools only fetch, and the guard against leaking is what the run knows and which addresses
  it may open, not the effect class. The words of a search do leave; they are at most 200 characters, few, and made from a
  question that was the owner's to send.
- Rejected: search built into a model provider (Gemini's is not in its free tier, Anthropic's and OpenAI's cost twice Brave
  or more, each works with one provider only, and what was read could not be checked or limited here); a page tool in the
  owner's run with an Allow card each time (a dozen cards for one question, tapped without reading).
- Not covered: PDFs and pages that need JavaScript cannot be read, and the report says so.
