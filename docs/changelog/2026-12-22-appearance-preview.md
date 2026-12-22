## The Appearance preview shows the real colours, and its look can be yours
- Settings → Appearance: the preview resolves every token in its own theme. The code block, button ink, shadows and topic colours were taken from the page around it. `lib/themeScopes.test.ts` guards this.
- Its parts take their colours from what a real post's do: the topic pill keeps the topic's colour, and the reading bar, contents and a link show what an accent changes.
- "Use on this device" keeps the previewed theme, mode and accent as your own; the help text says what visitors get instead.
- The accent dots are one part (`AccentSwatches`, `.k-accents`) for the header's menu and Settings, so they look the same in both, with the custom colour too.
