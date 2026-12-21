# Diagrams are compiled from a spec by the renderer, not drawn by the model

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
"Add a diagram for it" asked the model for Mermaid or raw SVG. Models are poor at coordinates: boxes overlap, arrows pass through boxes, colours are raw hex that ignore the themes, and nothing says whether the result reads in the light and dark themes. Plan W14 asks for a spec plus a compiler.

## Decision
The model describes the diagram as JSON (nodes, edges, direction). `render::diagram` validates it, lays it out in layers, draws the SVG on theme tokens with a title, description and semantic ids, and measures the result (edges through nodes, crossings, width, label fit, contrast per theme). The card sends what is wrong back to the model for two corrections at most and shows the rest. The output is a plain `:::diagram` block holding SVG, so the renderer needs no new directive. Cycle-closing edges are routed round the outside, or laid out reversed when that would cross a node.

## Why
A compiler is deterministic, testable and cheap in the browser (WASM, no round trip); the model only does what it is good at, choosing the nodes and what connects them. Its mistakes are the spec's (a node that is not in the list), which the renderer can name exactly, so the repair loop converges. Rejected: asking the model for SVG and cleaning it afterwards (the layout is still wrong); Mermaid (the layout, colours and fonts are not ours, and it needs script on the page); a layout crate (a dependency on the WASM path for a graph of at most 24 nodes). Theme findings are shown, not retried, because a model cannot change a site colour.

Not done: groups, a bench, and the assistant-page tool.
