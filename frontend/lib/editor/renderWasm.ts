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

/** What can be done about a directive problem: a syntax fix with one answer, a rewrite of the block, or the author's call. */
export type DirectiveRemedy = "mend" | "assist" | "yours";

export type DirectiveIssue = {
  line: number;
  severity: "error" | "warn" | "note";
  title: string;
  detail: string;
  remedy: DirectiveRemedy;
};

/** One accessibility or motion problem (`render::access`): the rule that found it, the block's line and what to do. */
/** What cleaning one SVG did (`render::svg::Cleaned`). */
export type SvgCleaned = {
  svg: string;
  bytes_before: number;
  bytes_after: number;
  removed: { what: string; count: number }[];
  colours: { from: string; to: string; count: number }[];
  /** Colours with no close theme token, left as drawn. */
  kept_colours: string[];
  ids: { from: string; to: string }[];
  /** The parts a post can animate or highlight by id. */
  targets: { id: string; kind: "node" | "edge" | "part" }[];
  warnings: string[];
  animations: number;
  title: string | null;
  desc: string | null;
  proposed_title: string | null;
};

/** One thing wrong with a compiled diagram, found by measuring it. */
export type DiagramProblem = { severity: "error" | "warning"; message: string };

/** A diagram spec compiled (`render::diagram`): the SVG, where each node sits, the edge ids, and what a reader would see wrong. */
export type DiagramCompiled = {
  compiled: {
    svg: string;
    width: number;
    height: number;
    nodes: { id: string; x: number; y: number; width: number; height: number }[];
    edges: string[];
    problems: DiagramProblem[];
  };
  /** The `:::flow` that says what the drawing is made of, ready to insert. */
  block: string;
};

/** A drawing told in steps (`render::diagram::stepped`): the `:::step-by-step` block, and what a reader would see wrong with it. */
export type SteppedCompiled = { block: string; problems: DiagramProblem[] };
export type SteppedArrow = { from: string; to: string; label: string | null; dashed: boolean };
export type SteppedStep = { caption: string; arrows: SteppedArrow[]; /** Boxes the step is about that none of its arrows touches. */ boxes: string[] };
/** What a `:::step-by-step` is drawn from (`render::diagram::stepped::SteppedSpec`). */
export type SteppedSpec = { nodes: { id: string; label: string; tone: FlowTone }[]; steps: SteppedStep[] };

/** What a `:::flow` says: its boxes and arrows (`render::diagram::Spec`). */
export type FlowSpec = {
  direction: "right" | "down";
  title: string | null;
  desc: string | null;
  nodes: { id: string; label: string; tone: FlowTone }[];
  edges: { from: string; to: string; label: string | null; dashed: boolean }[];
  /** Boxes with a name round some of the others. */
  groups: { name: string; around: string[] }[];
  /** The order it is told in: what each step lights (`queue`, `api -> queue`) and says. */
  steps: { parts: string[]; text: string }[];
  follow: boolean;
};
export type FlowTone = "acc" | "fnc" | "vio" | "grn" | "warn" | "bad" | "dim";

/** One small change to a `:::flow` (`render::diagram::edit::Edit`). */
export type FlowEdit =
  | { do: "add"; id: string; label: string; tone?: FlowTone }
  | { do: "rename"; id: string; label: string }
  | { do: "colour"; id: string; tone: FlowTone }
  | { do: "remove"; id: string }
  | { do: "connect"; from: string; to: string; label?: string | null; dashed?: boolean }
  | { do: "disconnect"; from: string; to: string }
  | { do: "relabel"; from: string; to: string; label: string }
  | { do: "box"; name: string; around: string[] }
  | { do: "unbox"; name: string }
  | { do: "about"; text: string }
  | { do: "direction"; direction: "right" | "down" }
  | { do: "steps"; steps: FlowSpec["steps"] }
  | { do: "follow"; on: boolean };

/** A `:::flow` after its edits: what it says, the block to store, what became of each edit, and the drawing for a wide and a narrow column. */
export type FlowEdited = {
  spec: FlowSpec;
  block: string;
  /** The ids of the parts an edit added or changed, or why it could not be made. */
  outcomes: ({ done: string[] } | { refused: string })[];
  drawn: { wide: DiagramCompiled["compiled"]; narrow: DiagramCompiled["compiled"] | null };
};

/** One part changing one property over one of the site's durations, for the preview's scrubber (`render::svg::choreo::Tween`). */
export type ChoreoTween = { target: string; property: "opacity" | "transform"; from: string; to: string; start_ms: number; duration_ms: number; easing: string };

/** A choreography compiled against a drawing: the `:::step-by-step` block, the frames in it, the timeline and the stylesheet. */
export type ChoreoCompiled = {
  block: string;
  frames: { caption: string; svg: string }[];
  timeline: ChoreoTween[];
  total_ms: number;
  css: string;
  warnings: string[];
};

export type AccessRule = "image-alt" | "figure-text" | "motion" | "autoplay" | "flashing" | "colour" | "contrast" | "reflow" | "heading-order";

export type AccessIssue = {
  line: number;
  rule: AccessRule;
  severity: "error" | "warn" | "note";
  title: string;
  detail: string;
  /** Inside a `:::` block, which the Checks tab's own image rule never looks into. */
  nested: boolean;
};

export type MendedDirectives = { markdown: string; mended: number; left: DirectiveIssue[] };

export type RenderedLink = { target: string; label: string; resolved: boolean };

/** What a sentence claims, which decides how it can be checked (`render::claims`). */
export type ClaimKind = "number" | "date" | "version" | "study" | "quote" | "absolute";

/** A sentence that states something a reader may want a source for, with the addresses it cites. */
export type ExtractedClaim = {
  /** A stable name for the claim, kept while the draft changes around it; the server finds the claim again by it. */
  id: string;
  kind: ClaimKind;
  text: string;
  figures: string[];
  cited: string[];
  paragraph: number;
  line: number;
};

export type Rendered = {
  html: string;
  reading_min: number;
  diagnostics: RenderDiagnostic[];
  /** The diagnostics sorted by what can be done about each (every one but a missing wikilink target). */
  directives: DirectiveIssue[];
  /** Every claim in the text, found by rules; whether one is true is checked against the page it cites. */
  claims: ExtractedClaim[];
  /** Accessibility and motion problems in the text, by rule. */
  access: AccessIssue[];
  /** The runnable blocks and projects as the server numbers them (`runnable_sources`). */
  runnable: { project: boolean; language: string }[];
  links: RenderedLink[];
};

export type LinkTarget = { slug: string; href: string; title: string };

/** A `:::codebase` block as the module sends it; `lib/codeProject/codec.ts` turns it into the editor's model. */
export type CodebaseWire = {
  title: string;
  files: { path: string; language: string; code: string; highlight: [number, number][]; ins: [number, number][]; del: [number, number][]; extra: string }[];
  steps: { file: string; ranges: [number, number][]; text: string; color?: number | null }[];
  entry: string | null;
  repo?: string | null;
  repoPath?: string | null;
};

export type ParsedCodebaseWire = { project: CodebaseWire; problems: string[] };

export type Renderer = {
  /** Markdown → the editor's document. */
  parse(markdown: string): JSONContent;
  /** The editor's document → Markdown. Throws if the module couldn't read it, which is a
   *  bug, and must fail the save rather than store an empty document. */
  serialize(doc: Node): string;
  /** Markdown → the HTML the site would show, with diagnostics and wikilinks. */
  render(markdown: string): Rendered;
  /** The text with every deterministic directive fix applied (or only the one at `line`), and what is still wrong. */
  mendDirectives(markdown: string, line?: number): MendedDirectives;
  /** The accessibility and motion problems in `markdown`; with `before`, only the ones it adds to that text. */
  accessIssues(markdown: string, before?: string): AccessIssue[];
  /** A block with its motion slowed and shortened until it can neither flash nor play on unasked; `null` when that takes more than times and repeats. */
  calmMotion(block: string): string | null;
  /** What a model's `markdown` would add in place of `before` that a proposal may not: script, a load from another site, an unknown block. */
  proposalProblems(markdown: string, before: string): string[];
  /** A pasted SVG cleaned (sanitized, colours on theme tokens, semantic ids) with a report of what changed; `title` and `desc` are written into it. Throws with words for the owner when the text is not an SVG. */
  cleanSvg(svg: string, words?: { title?: string; desc?: string }): SvgCleaned;
  /** A diagram spec (nodes, edges, direction) laid out and drawn on theme tokens. Returns every problem with the spec as a list when it can't be drawn, so the model can fix them in one round. */
  compileDiagram(spec: unknown): { ok: DiagramCompiled } | { error: string[] };
  /** Boxes, and the arrows between them at each step, drawn as a `:::step-by-step`. Lists every problem with the list when it can't be drawn. */
  compileStepped(spec: unknown): { ok: SteppedCompiled } | { error: string[] };
  /** What a `:::step-by-step` was drawn from; `null` for one that somebody drew or changed by hand. */
  readStepped(block: string): SteppedSpec | null;
  /** The `:::flow` in `block` with `edits` made, drawn. Lists every problem when the block or an edit cannot be read. */
  editFlow(block: string, edits?: unknown[]): { ok: FlowEdited } | { error: string[] };
  /** Steps (show, hide, dim, move, on ids the drawing has) compiled to stepped frames, a timeline and CSS. Lists every problem when it can't. */
  compileChoreography(svg: string, spec: unknown): { ok: ChoreoCompiled } | { error: string[] };
  /** A proposed block (`directive`, `args`, `body`) as directive Markdown, or why the registry refuses it (an argument the directive lacks, a value outside a choice, a required one missing). */
  blockMarkdown(proposal: { directive: string; args: Record<string, unknown>; body: string }): { ok: string } | { error: string };
  /** The text with every `:::` block written as plain Markdown (a callout as a labelled quote, tabs as headings), for feeds, print and cross-posts. */
  plainMarkdown(markdown: string): string;
  /** The words of a block that a grammar checker can read, each run with its place in `markdown`; every offset counts characters. */
  passages(markdown: string): PassageWire[];
  /** Where the formulas stand in a stretch of the editor's text, dollars included, by the rule the page is drawn with. */
  formulas(text: string): [number, number][];
  /** The pages `[[wikilinks]]` resolve to, until set again. */
  setLinkTargets(targets: LinkTarget[]): void;
  /** A `:::codebase` block's Markdown → its project, or `null` when the text holds none. `problems`
   *  lists what the form could not keep; then the editor offers the source only. */
  parseCodebase(source: string): ParsedCodebaseWire | null;
  /** A project → the block's Markdown. Throws if the module refused it, which is a bug. */
  writeCodebase(project: CodebaseWire): string;
};

/** One passage of a block: a title, a paragraph, a field of a `name | what it is` line. */
export type PassageWire = {
  text: string;
  /** `[offset in text, offset in the Markdown, length]` of each run written the same way in both. */
  runs: [number, number, number][];
  /** `[start, end]` in `text` of each noun that stands for code or a formula. */
  stand_ins: [number, number][];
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
  codebase_parse(ptr: number, len: number, capacity: number): void;
  codebase_write(ptr: number, len: number, capacity: number): void;
  mend_directives(ptr: number, len: number, capacity: number): void;
  access_issues(ptr: number, len: number, capacity: number): void;
  calm_motion(ptr: number, len: number, capacity: number): void;
  proposal_problems(ptr: number, len: number, capacity: number): void;
  plain_markdown(ptr: number, len: number, capacity: number): void;
  passages(ptr: number, len: number, capacity: number): void;
  clean_svg(ptr: number, len: number, capacity: number): void;
  compile_diagram(ptr: number, len: number, capacity: number): void;
  compile_stepped(ptr: number, len: number, capacity: number): void;
  read_stepped(ptr: number, len: number, capacity: number): void;
  edit_flow(ptr: number, len: number, capacity: number): void;
  compile_choreography(ptr: number, len: number, capacity: number): void;
  block_markdown(ptr: number, len: number, capacity: number): void;
  formulas(ptr: number, len: number, capacity: number): void;
};

type Operation = "parse" | "serialize" | "render" | "set_link_targets" | "codebase_parse" | "codebase_write" | "mend_directives" | "access_issues" | "calm_motion" | "proposal_problems" | "plain_markdown" | "clean_svg" | "compile_diagram" | "compile_stepped" | "read_stepped" | "edit_flow" | "compile_choreography" | "block_markdown" | "formulas" | "passages";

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
    mendDirectives: (markdown, line) => {
      const reply = call("mend_directives", JSON.stringify({ markdown, line }));
      if (reply === "") throw new Error("The renderer couldn't read the text to mend it.");
      return JSON.parse(reply) as MendedDirectives;
    },
    accessIssues: (markdown, before) => {
      const reply = call("access_issues", JSON.stringify({ markdown, before }));
      if (reply === "") throw new Error("The renderer couldn't read the text to audit it.");
      return JSON.parse(reply) as AccessIssue[];
    },
    calmMotion: (block) => call("calm_motion", block) || null,
    proposalProblems: (markdown, before) => {
      const reply = call("proposal_problems", JSON.stringify({ markdown, before }));
      if (reply === "") throw new Error("The renderer couldn't check the answer.");
      return JSON.parse(reply) as string[];
    },
    cleanSvg: (svg, words) => {
      const reply = call("clean_svg", JSON.stringify({ svg, ...words }));
      if (reply === "") throw new Error("The renderer couldn't read the SVG.");
      const answer = JSON.parse(reply) as { ok: SvgCleaned } | { error: string };
      if ("error" in answer) throw new Error(answer.error);
      return answer.ok;
    },
    editFlow: (block, edits = []) => {
      const reply = call("edit_flow", JSON.stringify({ block, edits }));
      if (reply === "") throw new Error("The renderer couldn't read the drawing.");
      return JSON.parse(reply) as { ok: FlowEdited } | { error: string[] };
    },
    compileDiagram: (spec) => {
      const reply = call("compile_diagram", JSON.stringify({ spec }));
      if (reply === "") throw new Error("The renderer couldn't read the diagram.");
      return JSON.parse(reply) as { ok: DiagramCompiled } | { error: string[] };
    },
    compileStepped: (spec) => {
      const reply = call("compile_stepped", JSON.stringify({ spec }));
      if (reply === "") throw new Error("The renderer couldn't read the steps.");
      return JSON.parse(reply) as { ok: SteppedCompiled } | { error: string[] };
    },
    readStepped: (block) => JSON.parse(call("read_stepped", block)) as SteppedSpec | null,
    compileChoreography: (svg, spec) => {
      const reply = call("compile_choreography", JSON.stringify({ svg, spec }));
      if (reply === "") throw new Error("The renderer couldn't read the steps.");
      return JSON.parse(reply) as { ok: ChoreoCompiled } | { error: string[] };
    },
    blockMarkdown: (proposal) => {
      const reply = call("block_markdown", JSON.stringify(proposal));
      if (reply === "") throw new Error("The renderer couldn't read the block.");
      return JSON.parse(reply) as { ok: string } | { error: string };
    },
    plainMarkdown: (markdown) => call("plain_markdown", markdown),
    passages: (markdown) => JSON.parse(call("passages", markdown)) as PassageWire[],
    formulas: (text) => JSON.parse(call("formulas", text)) as [number, number][],
    setLinkTargets: (targets) => void call("set_link_targets", JSON.stringify(targets)),
    parseCodebase: (source) => JSON.parse(call("codebase_parse", source)) as ParsedCodebaseWire | null,
    writeCodebase: (project) => {
      const markdown = call("codebase_write", JSON.stringify(project));
      if (markdown === "") throw new Error("The renderer couldn't read the code project.");
      return markdown;
    },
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

/** Start the download before there is anything to draw, so the first draw doesn't wait for it. Whoever draws handles a failure. */
export function warmRenderer(): void {
  void loadRenderer().catch(() => undefined);
}

/** The renderer if it has loaded already, for screens that draw something else until it has. */
export function rendererIfLoaded(): Renderer | null {
  return loaded;
}

/** The renderer once `loadRenderer` has finished. The editor mounts only after that, so its
 *  NodeViews can render synchronously. */
export function loadedRenderer(): Renderer {
  if (!loaded) throw new Error("The editor's renderer is used before it has loaded.");
  return loaded;
}
