## Scripts, styles and the editor's WebAssembly are packed with brotli at build
- `next build` is followed by `scripts/precompress.mjs`, which writes a `.br` beside every script and stylesheet, and `next.config.mjs` answers with it. The stylesheet is 149 KB on the wire, down from 198 KB. Compressing at this level takes too long to do while a reader waits.
- The renderer's WebAssembly is served as brotli too: 459 KB, down from 599 KB. A reader without brotli gets gzip as before.
- `just render-wasm` and `scripts/sandbox.sh wasm` remove old packed copies, which would have been served in place of the new file.
