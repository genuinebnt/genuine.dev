## Topic cards redesigned once for Home and /topics (board 47, option B)
- New `TopicCardView` (components/topic) is the one topic card on Home and the Topics index: colour wash head with the post count, the newest post as the lead, the read share at the foot. Replaces the Home `.tp-card` and the index `.topic-card*` styles (deleted) so the two places cannot drift.
- `TopicCard` now carries `recent` (the three newest posts with summary and minutes) instead of `latest`; Home builds its cards with `topicCards` too, so both places read the same data.
- Rows of cards fill the width (`.tc-flow`, last row stretches) and five topics on /topics become a feature card beside a 2 x 2: Security is never alone on a row.
- `Meter` gets `flat`: the read share is a 4 px track and fill with no knob, because the round thumb read as a slider. Other `k-rdbar` bars are unchanged.
- Home on a phone folds every topic card but the first into one row; fully read topics say "All read".
- Board: `docs/redesign/Refresh47-Topic-cards.dc.html` (three options; B was picked by the owner).
