/**
 * The site's renderer, compiled to WebAssembly (`backend/crates/render-wasm`), for the editor.
 *
 * The editor never parses Markdown itself: loading a document, writing it back and rendering
 * a directive all go through the same Rust crate the API renders with, so what the editor
 * shows is what the site shows. Code is the exception: the module leaves syntect out and the
 * editor highlights with lowlight, which is about 20 times faster in the browser
 * (`frontend/bench/editorCodec.mjs`). The module is fetched once per editor
 * session, from the API, and only on `/admin/edit*`.
 *
 * The ABI is a few exports (see the crate's docs): copy the request into memory from
 * `alloc`, call the operation, read the reply from `output_ptr`/`output_len`.
 */

import type { JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { API } from "../apiBase";
import { encodeDocument } from "./wire";

/** Something the renderer understood, but probably not as the author meant it. */
export type RenderDiagnostic = { line: number; message: string };

export type RenderedLink = { target: string; label: string; resolved: boolean };

export type Rendered = {
  html: string;
  reading_min: number;
  diagnostics: RenderDiagnostic[];
  links: RenderedLink[];
};

export type LinkTarget = { slug: string; href: string; title: string };

export type Renderer = {
  /** Markdown → the editor's document. */
  parse(markdown: string): JSONContent;
  /** The editor's document → Markdown. Throws if the module couldn't read it, which is a
   *  bug, and must fail the save rather than store an empty document. */
  serialize(doc: Node): string;
  /** Markdown → the HTML the site would show, with diagnostics and wikilinks. */
  render(markdown: string): Rendered;
  /** The pages `[[wikilinks]]` resolve to, until set again. */
  setLinkTargets(targets: LinkTarget[]): void;
};

type Exports = {
  memory: WebAssembly.Memory;
  alloc(len: number): number;
  output_ptr(): number;
  output_len(): number;
  parse(ptr: number, len: number, capacity: number): void;
  serialize(ptr: number, len: number, capacity: number): void;
  render(ptr: number, len: number, capacity: number): void;
  set_link_targets(ptr: number, len: number, capacity: number): void;
};

type Operation = "parse" | "serialize" | "render" | "set_link_targets";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Wrap an instantiated module. Exported for the benchmarks, which load the file directly. */
export function rendererFromInstance(instance: WebAssembly.Instance): Renderer {
  const wasm = instance.exports as unknown as Exports;

  function call(operation: Operation, request: string): string {
    // UTF-8 takes at most three bytes per UTF-16 unit. Encoding straight into the module's
    // memory skips the copy `TextEncoder.encode` would make; the module frees the whole block.
    const capacity = request.length * 3;
    const pointer = wasm.alloc(capacity);
    // `memory.buffer` is re-read after every call into the module: an allocation can grow
    // memory, which detaches the previous buffer.
    const { written } = encoder.encodeInto(request, new Uint8Array(wasm.memory.buffer, pointer, capacity));
    wasm[operation](pointer, written, capacity);
    return decoder.decode(new Uint8Array(wasm.memory.buffer, wasm.output_ptr(), wasm.output_len()));
  }

  return {
    parse: (markdown) => JSON.parse(call("parse", markdown)) as JSONContent,
    serialize: (doc) => {
      const markdown = call("serialize", encodeDocument(doc));
      // Any document writes at least a newline; an empty reply is the module's "unreadable".
      if (markdown === "") throw new Error("The renderer couldn't read the document to save it.");
      return markdown;
    },
    render: (markdown) => JSON.parse(call("render", markdown)) as Rendered,
    setLinkTargets: (targets) => void call("set_link_targets", JSON.stringify(targets)),
  };
}

let loading: Promise<Renderer> | null = null;
let loaded: Renderer | null = null;

/** The renderer, loaded on first use and shared by everything in the editor. */
export function loadRenderer(): Promise<Renderer> {
  loading ??= WebAssembly.instantiateStreaming(fetch(`${API}/api/editor/render.wasm`))
    .then(({ instance }) => (loaded = rendererFromInstance(instance)))
    .catch((error: unknown) => {
      // A failed load (offline, a deploy mid-flight) must be retryable, not cached forever.
      loading = null;
      throw error;
    });
  return loading;
}

/** The renderer once `loadRenderer` has finished. The editor mounts only after that, so its
 *  NodeViews can render synchronously. */
export function loadedRenderer(): Renderer {
  if (!loaded) throw new Error("The editor's renderer is used before it has loaded.");
  return loaded;
}
