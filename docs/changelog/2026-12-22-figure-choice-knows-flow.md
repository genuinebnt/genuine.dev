## The figure choice knows about the boxes-and-arrows block
- `article-blocks` sends boxes and arrows to `:::flow` before Mermaid or a hand-made drawing, and stages to its `@step` lines where the block has them.
- The rows of a `:::flow` are no longer read as sentences by the assistant's grammar check and the claim checker. Whether a block holds data is now decided by an exhaustive match, so a new kind of block cannot be missed the way this one was.
