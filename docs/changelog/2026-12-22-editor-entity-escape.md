## Editor: a save can no longer turn typed text into a character reference
- Text such as `&#1` followed by a `;` whose bold has no Markdown was saved as `&#1;` and read back as one control character; the writer now escapes an `&` whose name runs to the end of its stretch of text.
