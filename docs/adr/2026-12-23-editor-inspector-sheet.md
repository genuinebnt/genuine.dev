# The editor's right panel is one sheet of names and values

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

The look described here (no boxes, names left and values right, `ReadyLine`) was replaced by ADR 2026-12-23-editor-panel-cards.
How settings are listed, found and folded still holds.

## Context
Every tab of the right panel had grown its own cards. The Document and Checks tabs were each about 4,000px tall, the same
finding showed up to nine times, readiness was worked out in two places that disagreed, and the phone had a second
copy of the settings and of the checks.

## Decision
- A setting is a `Property`: its name on the left, its value on the right, no box until it is pointed at or written in. What
  it does is a tooltip on the name, written out where there is only a finger.
- What every document needs is always in sight. Anything else goes in a `Fold`, closed at first, whose hint says what is
  inside. A fold is `held` open while something in it runs or waits for an answer.
- `lib/editor/documentSettings.ts` lists every setting with the section it is in. The one field at the top finds from it, and
  anything that opens a setting goes through `showSetting`, so a new setting is added in one place.
- `ReadyLine` is the only place that says whether the document can go out.
- The panel, the left panel (once a tab is moved there) and the phone's sheet draw the same `DocumentTab` and `ChecksTab`.
- The styles are in `styles/_inspector.scss`.

## Why
- The panel is read far more often than it is filled in, so values should look like text and not like a form.
- Rejected: tabs inside the Document tab. They hide a setting as well as a fold does, but cannot say what is set in it.
