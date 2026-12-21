## 2026-12-21 — The Assistant screens have no footer
- The Assistant page and its sub-pages (memory, inbox) no longer end with the site footer: the chat fills the window, so the footer only sat under the fold (owner: "Full-screen agent screen dont need the large footer"). `isAssistantScreen` in `lib/agent/dock.ts` is shared by the dock's availability check and the page chrome.
