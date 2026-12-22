## The directive registry draws every block
- The renderer, the editor codec and the accessibility audit look a `:::` block up in the registry; the hard-coded `match` is gone, so a block cannot be drawn without an entry.
- `:::codebase` has an entry, so the assistant and the composer are told about it and the fallback audit no longer calls it unknown.
