## Analytics shows how fast pages feel, and where the time goes
- Analytics → Speed says how many pages felt fast, what held up the rest, and how each wait splits into connecting, the network, the server, the database, the page's code and drawing. It narrows to you or readers, phone or computer, and shows p50 to p99. Board: `docs/redesign/SpeedPage.html`.
- Its Log has every opened page with its steps, so one slow visit can be read from the press to the drawn page.
- The admin's header shows the server and the network apart, in place of the one API number, and says which half it is when a moment is slow.
- Insights say when distance is most of the wait, when a page asks for things one after another, and when the network or the server is slower than usual today.
- Every API answer says what it took and how much of that was the database, in `Server-Timing`. Measured with and without: no difference in answers, at most 1% more processor time.
- Visits are kept without anything that says who a reader is (ADR 2026-12-23-where-the-time-of-a-visit-went): the steps for 30 days, the rest for 90. Search engines are left out.
- The AI page's chart, log and panels became shared parts of Analytics, so both pages read the same way.
