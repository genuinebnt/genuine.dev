## Editor: a pending suggestion no longer crashes the page when the draft is replaced

- Selecting all and typing or deleting, or going to the Markdown view and back, with an AI suggestion waiting showed the error page ("There is no position after the top-level node"): a suggestion whose words were gone stayed, spanning the whole document. It is now dropped once it no longer sits inside one block of text.
- Coming back from the Markdown view replaces only what differs, so suggestions over untouched text stay where they are.
