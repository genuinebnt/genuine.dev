## Long work: plan first, the usual time, what it found so far
- **Plan first** in the composer: for the next message the assistant answers with a numbered plan and runs nothing; the card under it says how long its longer runs usually take and cost, and Run the plan sends the go-ahead. Board 22h; ADR `usual-time-from-the-run-index`.
- After ten seconds the run line adds "usually 40 s to 2 min", a range from that agent's last thirty longer runs (`GET /admin/agent/estimate`); with fewer than five it says nothing.
- A tool can show what it has found while it runs: a card with a title and lines (`partial` frames). `research.ask` lists the posts its helper has opened.
