## Editor: say what each section is for
- `EditorRoom.dc.html` section 4, approved as drawn. The Outline holds one line for the post ("When you finish, you can…") and one under each heading. Enter goes to the next line. "Hide the lines" goes back to the plain outline.
- ✦ Compare with the draft makes one model call and marks what falls short under its line, with the paragraph to look at. A section with no line gets a suggested one to Keep. Nothing is changed by itself.
- A line is an attribute of its heading in the editor, so it follows a move, a rename, a cut and an undo. It is stored in `metadata.promise` and `metadata.purposes`, never in the Markdown.
- Readers never get them: `metadata_registry::for_readers` takes both keys out of the public post and search answers.
- Start a post writes them for you: the outline step gives each section its purpose, and an accepted section keeps it. A purpose with a figure that is in none of your facts is left out.
- The JSON reading that five AI tools each had a copy of is now `lib/editor/jsonAnswer.ts`.
