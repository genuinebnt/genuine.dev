/**
 * Runs in Chromium (see `editorCodec.mjs`): the editor's Markdown and highlighting paths,
 * the WASM renderer against the JavaScript it replaced, each measured end to end, boundary
 * included (UTF-8 copies, JSON on both sides, building the ProseMirror document).
 */

import { Editor } from "@tiptap/core";
import { TableKit } from "@tiptap/extension-table";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import StarterKit from "@tiptap/starter-kit";
import { Node } from "@tiptap/core";
import { common, createLowlight } from "lowlight";
import { Markdown } from "tiptap-markdown";

import { registerDirectiveRule } from "../components/editor/markdownDirectives";
import { rendererFromInstance } from "../lib/editor/renderWasm";
import { schemaExtensions } from "../lib/editor/schema";

type Result = { name: string; js: number; wasm: number };

declare global {
  interface Window {
    runBench(wasm: ArrayBuffer, markdown: string): Promise<Result[]>;
  }
}

/** The directive node as the old editor defined it, minus its React view. */
const LegacyDirective = Node.create({
  name: "directive",
  group: "block",
  atom: true,
  addAttributes: () => ({ name: { default: "" }, source: { default: "" } }),
  parseHTML: () => [
    {
      tag: "div.tt-directive",
      getAttrs: (el) => ({
        name: (el as HTMLElement).getAttribute("data-name") ?? "",
        source: (el as HTMLElement).getAttribute("data-source") ?? "",
      }),
    },
  ],
  renderHTML: ({ HTMLAttributes }) => ["div", { class: "tt-directive", "data-source": HTMLAttributes.source }],
  addStorage: () => ({
    markdown: {
      serialize(state: any, node: any) {
        state.write(node.attrs.source);
        state.closeBlock(node);
      },
      parse: { setup: (md: any) => registerDirectiveRule(md) },
    },
  }),
});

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

function codeBlocks(markdown: string): { code: string; language: string }[] {
  const blocks: { code: string; language: string }[] = [];
  const parts = markdown.split("```");
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const newline = parts[i].indexOf("\n");
    blocks.push({ language: parts[i].slice(0, newline).split(" ")[0] || "plaintext", code: parts[i].slice(newline + 1) });
  }
  return blocks;
}

window.runBench = async (wasmBytes, markdown) => {
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const wasm = rendererFromInstance(instance);
  const lowlight = createLowlight(common);

  const legacy = new Editor({
    element: document.createElement("div"),
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      CodeBlockLowlight.configure({ lowlight }),
      TableKit,
      LegacyDirective,
      Markdown.configure({ html: false }),
    ],
  });
  const current = new Editor({ element: document.createElement("div"), extensions: schemaExtensions() });

  const results: Result[] = [];
  const getMarkdown = () => (legacy.storage as any).markdown.getMarkdown() as string;

  results.push({
    name: "open a document (Markdown → editor)",
    js: time(() => legacy.commands.setContent(markdown)),
    wasm: time(() => current.commands.setContent(wasm.parse(markdown))),
  });
  legacy.commands.setContent(markdown);
  current.commands.setContent(wasm.parse(markdown));
  results.push({
    name: "save a document (editor → Markdown)",
    js: time(getMarkdown),
    wasm: time(() => wasm.serialize(current.state.doc)),
  });

  results.push({
    name: "render the document (checks, directive previews)",
    js: Number.NaN,
    wasm: time(() => wasm.render(markdown)),
  });
  return results;
};
