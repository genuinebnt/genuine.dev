## Editor: one row for the document, and a Zen that shows only the page
- `EditorRoom.dc.html` section 1, approved as drawn. The bars above the page take 147 px instead of 229: the header leaves out its second tier while a document is open (`one-tier`), and the tab strip and document bar are one row (`DocRow`). `DocBar`, `DocTabs` and the breadcrumb are deleted.
- A tab shows the document's title instead of its slug; the open one adds its status and the unsaved dot. The row says whether the text is saved, and a failed save turns red with Retry (`SaveNote`).
- Start a post, Duplicate, Schedule, Unpublish and Discard changes are behind ⋯, each only when the document's state allows it.
- Zen is its own state in the layout, not "both panels closed": it hides the site header, every bar, the activity bar and the rail, and remembers which panels to bring back. A small bar says whether the text is saved and how long it is; it fades while you type and returns when the pointer moves or a save fails.
- Escape leaves Zen, after a menu, a waiting suggestion or ghost text has had it. ProseMirror keeps every Escape pressed in the text, so the lowest-priority key of the `bridge` extension passes on the ones nothing wanted.
- In Zen the selection bar carries Bold, Italic and Inline code, as the formatting strip is away.
- The phone editor is unchanged.
