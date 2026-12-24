## Safari's engine in the automatic checks

- One more layout check on every pull request: `npm run layout:safari` (`frontend/parity/review/safari.mjs`) opens the public pages and every article at the width of a phone in Chromium and in WebKit, and fails when a page does not open there or a drawing lacks a part. Every change was checked in Chromium only, so arrowheads that Safari left out went live.
- Drawings are compared as pictures without their words, a part at a time (`parity/review/drawings.mjs`); a line that falls between two pixels does not count. The check of the checks (`npm run review:selftest`) holds it to a missing arrowhead.
- It is the engine and not the phone: Safari's address bar, its gestures and iOS are not covered.
