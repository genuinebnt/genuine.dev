## One small bar on cards, tables and in the editor
- A share of something (read, sent, used, done) is drawn by one part, `FillBar`. About twenty places had a bar of their own, from 2 to 8 px high, each with its own track, corners, easing and rule for reduced motion. `Meter` is that bar with a name and a value above it.
- A bar is 4 px, 5 px on a phone, and 3 px along a card's edge. It fills when it appears and eases to a new value; with motion reduced it is simply there. Bars that wait for the assistant slide in violet everywhere.
- On a post's card the bar has the topic's colour on a computer too. It was green there and the topic's colour on a phone.
- `SmoothFill` is gone: the browser eases the bar itself, so it has its value before any script runs. The unused `.k-rule3` went with the copies.
