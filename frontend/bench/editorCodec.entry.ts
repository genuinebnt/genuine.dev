/**
 * Runs in Chromium (see `editorCodec.mjs`): the editor's Markdown paths through the WASM
 * renderer, each measured end to end, boundary included (UTF-8 copies, the save stream,
 * building the ProseMirror document).
 */

import { Editor } from "@tiptap/core";
import { rendererFromInstance } from "../lib/editor/renderWasm";
import { schemaExtensions } from "../lib/editor/schema";

export type BenchResult = { id: "open" | "save" | "render"; name: string; ms: number };

declare global {
  interface Window {
    runBench(wasm: ArrayBuffer, markdown: string): Promise<BenchResult[]>;
  }
}

/** Median milliseconds per call, after a warm-up. Each sample times a batch of calls:
 *  `performance.now()` is coarsened to 0.1 ms on a page that isn't cross-origin isolated. */
function time(run: () => unknown, iterations = 40, batch = 10): number {
  for (let i = 0; i < 5; i++) run();
  const samples: number[] = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    for (let j = 0; j < batch; j++) run();
    samples.push((performance.now() - start) / batch);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)];
}

window.runBench = async (wasmBytes, markdown) => {
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const wasm = rendererFromInstance(instance);
  const editor = new Editor({ element: document.createElement("div"), extensions: schemaExtensions() });

  const results: BenchResult[] = [];
  results.push({ id: "open", name: "open a document (Markdown → editor)", ms: time(() => editor.commands.setContent(wasm.parse(markdown))) });
  editor.commands.setContent(wasm.parse(markdown));
  results.push({ id: "save", name: "save a document (editor → Markdown)", ms: time(() => wasm.serialize(editor.state.doc)) });
  results.push({ id: "render", name: "render the document (checks, previews)", ms: time(() => wasm.render(markdown)) });
  return results;
};
