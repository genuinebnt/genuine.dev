## What strangers send can't lead the owner off the site or run in their browser

- A page view may only name a page of this site (`domain::is_site_path`, shared with the reader's sign-in return address).
  Before, a script could report a visit to `//other.example`, which then showed in Analytics → Top pages as a link that left the site.
- Answers in ⌘K are drawn by the same part as every other assistant reply (`RichAnswer`), which cleans them. They used to be
  inserted as rendered, so words an assistant repeated from a comment or a page could have run as code in the owner's browser.
- The comment renderer has an attack test: raw HTML, language words, terminal colours, link titles, script links and forged
  code-block placeholders all stay text.
