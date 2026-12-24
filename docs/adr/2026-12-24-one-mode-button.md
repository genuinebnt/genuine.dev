# One button for light, dark and system

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: "the sun/moon button and `T` drop the pick when the result matches the default" in ADR 2026-12-22-reader-theme-kept
  and ADR 2026-12-23-default-mode

## Context
The header had a button for light and dark, and the Appearance menu beside it had Light, Dark and System. The owner asked to keep
only the button, with system in it.

## Decision
`ModeButton` goes through the three modes in the order of `modeAfter`: system, the look the device is not in, the one it is in,
system again. `T` and ⌘K do the same. `html[data-theme-mode]` holds the mode asked for, set by the boot script before first paint and
by `applyTheme`, and the stylesheet draws the button's icon from it. A phone has no such button: it chooses in "You" (`QuickLook`) or in
a post's text sheet. Picking the owner's default mode still follows it, as before.

## Why
With system one press away, a press no longer has to guess that light or dark meant "follow the device". A fixed order would make the
first press on a light device go from system to light, which looks like a dead button. Rejected: a menu on the button, which takes
two presses for what took one.
