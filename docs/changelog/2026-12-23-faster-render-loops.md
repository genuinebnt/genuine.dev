## Rendering long posts takes a fifth less time
- Found with a CPU profile of the editor's WebAssembly over the forty longest posts, and the same code renders on the server. All outputs are byte for byte what they were.
- Addresses, style values and entities are only copied when something in them has to change; most are looked at once and left.
- The contrast check reads channel brightness from a table of 256 values, where it called `powf` for each, and finds tags and declarations by searching for one character.
- The claim check reads a sentence once, on the text itself, and no longer makes a list of its characters first.
- Nested `:::` blocks are moved into place, not cloned.
