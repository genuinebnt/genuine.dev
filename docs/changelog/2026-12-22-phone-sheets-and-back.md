## Phone sheets and back
- One bottom sheet for contents, reading tools, Filters, the Graph's page, ⌘K, answers and the assistant (`components/ui/Sheet.tsx`, ADR 2026-12-22-phone-sheet). The grip and header pull it down, a short pull springs back, it leaves the way it came, and the page behind stays still.
- Tapping a section in Contents, a highlight in My highlights or a section in the companion now goes there: the sheet's history entry is popped before the jump, not after it.
- Closing any overlay leaves the page where it is, also when it was scrolled behind the Graph's sheet; the browser used to put it back where it was when the overlay opened.
- Contents shows more: the sections are stops on one line, filled up to where the reader is, with the current one marked and in view; the tools are one row, and the list fades where there is more. The reader bar names the current section and the minutes left.
- Reading settings, My highlights, Listen and the companion have a title, a back button to Contents, a close button, rows clear of each other and steps a thumb can hit. "Put the pill back" and "press H" are gone from phones.
- The reader's Back button returns to the page and place the reader came from, not always to Articles. The phone's Back closes an expanded code project or its Files sheet instead of leaving the post.
- Filters was mounted twice, so it opened two sheets and two history entries; its Show button now stays in view on a short screen.
