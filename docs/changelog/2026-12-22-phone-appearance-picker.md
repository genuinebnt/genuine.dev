## Phones can change the theme and accent again

- The header's Appearance button was hidden on phones, so a reader on a phone had no way to pick an accent, a theme or the comfort settings. It now shows there and opens a bottom sheet with the same controls as the desktop popover.
- A reading page's header has no room for it, so its Contents sheet has an "Appearance" tool. It follows the owner's switch in Settings → Navigation, like the header button.
- The controls moved to `AppearancePanel`, shared by the popover and both sheets.
