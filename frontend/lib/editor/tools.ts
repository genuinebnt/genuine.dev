/**
 * The editor assistant's built-in tools, as one list (AGENT-PLAN §64.3). The `/ai` menu, the selection
 * tooltip's Tools menu, the strip's rewrites, the right panel's Tools tab and the assistant (through the
 * `editor.run_tool` tool, which reads `backend/src/infra/agent/domains/editor/tools.json`, this list as data)
 * all read it, so a tool added here shows up in all of them. A tool is data: where it applies, what it asks,
 * where its answer goes, the checks it passes first and what it costs. No React and no editor here, so the
 * choices are testable.
 */
import { LAB_INSTRUCTION } from "./titleLab";

/** The kind of place the caret or selection is in, which decides what the assistant offers. */
export type CaretKind = "empty" | "paragraph" | "heading" | "code" | "list" | "table" | "directive" | "other";

/** Where a tool's answer goes: over the selection, over the whole block, after the block, or at the top of the document. */
export type ToolScope = "selection" | "block" | "after" | "start";

export type ToolGroup = "Write" | "Clarity" | "Structure" | "Code" | "Evidence" | "Visual";

/**
 * What the owner gets back: a W1 block diff to accept or reject, a new block inserted through the composer card,
 * a short note written to a field or after the block, or a panel card with options to choose from.
 */
export type OutputKind = "diff" | "insert" | "note" | "panel";

/** The checks a tool's answer passes before it is shown. A closed list, so each name means one thing in the tests and the docs. */
export type CheckId =
  /** The site renderer re-renders the answer; problems go back to the model for up to two repairs. */
  | "renderer"
  /** The answer is shown as the changed words only. */
  | "word-diff"
  /** Readability scores are measured in the browser before and after. */
  | "readability"
  /** Every number, name and code span of the original is still there. */
  | "facts-kept"
  /** The glossary is looked at first; an existing entry is reused. */
  | "glossary"
  /** Length limits (a summary, a title, a search snippet) are measured, not asked for. */
  | "length"
  /** The answer is parsed by rule, not guessed. */
  | "parse"
  /** The Mermaid source is linted. */
  | "mermaid-lint"
  /** Examples are run against the real expression. */
  | "regex-run"
  /** Names and versions come from the package lookup. */
  | "package-info"
  /** The code runner re-runs the block when one is set up. */
  | "runner"
  /** Code the answer quotes is copied from the selection; a quote that is not there is flagged (W13). */
  | "quoted";

/**
 * Tools that do more than send their instruction to the composer: they run rules in the browser first, or open a card. The
 * assistant ignores this and takes the instruction (the model path), so every tool stays runnable by it, except the two
 * that run code, which it is not offered (a model cannot run anything).
 */
export type ToolHandler = "clarity" | "style-pass" | "consistency" | "define" | "transition" | "title-lab" | "tldr" | "repurpose" | "visual" | "clean-svg" | "diagram-spec" | "animate-diagram" | "visual-pass" | "split" | "cite" | "test-blocks" | "run-block" | CodeHandler;

/** The code tools that open a card in the AI tab: each one runs rules in the browser and checks what the model says. */
export type CodeHandler = "types-diagram" | "command" | "regex" | "complexity" | "version-stamp" | "error-decoder";

/** `local` runs in the browser (or asks only a registry) and never uses the model; `cheap` is one small model call; `model` is a larger or repeated one. */
export type Cost = "local" | "cheap" | "model";

/** A tool's prompt as versioned data (AGENT-PLAN §54): bump `version` when the instruction changes meaning. */
export type Skill = { name: string; version: number };

export type Tool = {
  id: string;
  label: string;
  hint: string;
  group: ToolGroup;
  /** Every kind of place the tool applies in; `document` tools apply anywhere and ignore the caret. */
  places: CaretKind[] | "document";
  /** Sent as the instruction to the composer. */
  instruction: string;
  scope: ToolScope;
  /** True when there is nothing to act on without selected text, so the `/ai` menu at a bare caret never offers it. */
  needsSelection?: boolean;
  output: OutputKind;
  skill: Skill;
  checks: CheckId[];
  cost: Cost;
  handler?: ToolHandler;
  /** True when there is nothing to act on unless the block holds a drawing (`<svg`), so the `/ai` menu offers it only there. */
  needsDrawing?: boolean;
  /** Also a chip at the top of the AI tab, which reads its chips from here and keeps no list of its own. */
  chip?: boolean;
  /** One of the selection strip's buttons (and the tooltip's), which are these tools and no list of their own. */
  strip?: boolean;
  /** True when the tool changes the shape of the text and must not change its words, so the card offers "keep every sentence". */
  keepsWords?: boolean;
  /** True when the tool never asks the model (it runs rules or the sandbox), so it stays usable with no assistant set up. */
  modelFree?: boolean;
};

type ToolSpec = Omit<Tool, "output" | "skill" | "checks" | "cost"> & Partial<Pick<Tool, "output" | "skill" | "checks" | "cost">>;

/** A tool with the defaults most share: a block it replaces is a diff, one it adds is an insert, both checked by the renderer. */
function tool(spec: ToolSpec): Tool {
  const replaces = spec.scope === "block" || spec.scope === "selection";
  return {
    output: replaces ? "diff" : "insert",
    skill: { name: spec.id, version: 1 },
    checks: ["renderer"],
    cost: "cheap",
    ...spec,
  };
}

const WRITE_BEFORE: Tool = tool({
  id: "write-before",
  label: "Write the paragraph before it",
  hint: "",
  group: "Write",
  places: ["code", "directive", "other"],
  instruction: "Write the paragraph that should come just before this block, leading into it. Do not repeat the block.",
  scope: "after",
});

/**
 * Every tool, in the order a menu shows them for a place. Ids are unique across the whole list.
 * Each instruction is one the composer already understands; the composer checks the answer with the renderer.
 */
export const TOOLS: Tool[] = [
  ...[
    { id: "rewrite", label: "Rewrite", instruction: "Rewrite this text so it reads better, keeping its meaning, its voice and any Markdown in it. Answer with the new text only." },
    { id: "shorten", label: "Shorten", instruction: "Shorten this text, keeping every fact and any Markdown in it. Answer with the new text only." },
    { id: "expand", label: "Expand", instruction: "Expand this text with a sentence or two more detail, in the same voice, keeping any Markdown in it. Answer with the new text only." },
    { id: "fix-tone", label: "Fix tone", instruction: "Fix the tone of this text: plain, direct and friendly, no hype, no filler. Keep any Markdown in it. Answer with the new text only." },
  ].map(({ id, label, instruction }) =>
    tool({ id, label, hint: "", group: "Write", places: ["paragraph", "heading", "list"], needsSelection: true, instruction, scope: "selection", checks: ["word-diff"], strip: true }),
  ),

  tool({ id: "draft-section", label: "Draft this section", hint: "from the heading above", group: "Write", places: ["empty"], instruction: "Draft the section that belongs here, from the nearest heading above and the rest of the draft. Match its voice and depth.", scope: "after" }),
  tool({ id: "continue", label: "Continue from the last paragraph", hint: "", group: "Write", places: ["empty"], instruction: "Continue the draft from the paragraph above with the next paragraph or two.", scope: "after" }),
  tool({ id: "add-example", label: "Add an example", hint: "code or a small scenario", group: "Write", places: ["empty"], instruction: "Add a short, concrete example that illustrates the point just made above.", scope: "after" }),

  tool({ id: "clarity-pass", label: "Clarity pass", hint: "jargon, undefined acronyms, long and passive sentences", group: "Clarity", places: "document", instruction: "Clarify this text for a newcomer: replace jargon with plain words, spell out each initialism once, split sentences over 30 words and turn passive chains into active sentences. Keep every fact, number, name and code span.", scope: "selection", handler: "clarity", cost: "local", checks: ["readability", "facts-kept", "word-diff"] }),
  tool({ id: "style-pass", label: "Style pass", hint: "every flagged sentence at once, only those go to the model", group: "Clarity", places: "document", instruction: "Fix the style problems in this text: padding words, claims with no number, sentences over 30 words, passive chains and sentences that all open the same way. Keep every fact, number, name and code span.", scope: "selection", handler: "style-pass", cost: "local", checks: ["facts-kept", "word-diff"] }),
  tool({ id: "consistency", label: "Consistency", hint: "the same thing written two ways, in this post", group: "Clarity", places: "document", instruction: "Find the same thing written two ways in this text (casing such as GitHub and Github, spelling variants, ms and milliseconds) and rewrite it using the more common form. Change nothing else.", scope: "selection", handler: "consistency", cost: "local", checks: ["glossary", "word-diff"] }),
  tool({ id: "tighten", label: "Tighten", hint: "same meaning, fewer words", group: "Clarity", places: ["paragraph"], instruction: "Tighten this paragraph. Keep every fact, its voice and its Markdown.", scope: "block" }),
  tool({ id: "expand-paragraph", label: "Expand the paragraph", hint: "a sentence or two more", group: "Clarity", places: ["paragraph"], instruction: "Expand this paragraph with a sentence or two more detail, in the same voice.", scope: "block" }),
  tool({ id: "explain-simply", label: "Explain it more simply", hint: "for a newcomer", group: "Clarity", places: ["paragraph"], instruction: "Rewrite this paragraph so a newcomer would follow it, without losing accuracy.", scope: "block" }),
  tool({ id: "to-callout", label: "Turn it into a callout", hint: "block", group: "Structure", places: ["paragraph"], instruction: "Turn this paragraph into the :::callout directive that fits it best (pick the tone), keeping its meaning.", keepsWords: true, scope: "block" }),
  tool({
    id: "diagram-for",
    label: "Add a diagram for it",
    hint: "nodes and edges laid out and checked in every theme",
    group: "Structure",
    places: ["paragraph"],
    instruction:
      "Describe a diagram that illustrates this paragraph as JSON: nodes with an id, a label of at most 32 characters and a tone, and edges between them. Use only names and steps the paragraph mentions. Answer with the JSON only.",
    scope: "after",
    checks: ["renderer"],
    cost: "model",
    handler: "diagram-spec",
  }),
  tool({ id: "define-term", label: "Define this term", hint: "your glossary first, else an aside", group: "Clarity", places: ["paragraph"], needsSelection: true, instruction: "Write a one or two sentence definition of the selected term as an :::aside placed after this paragraph. Define only what the draft and the site already say it means.", scope: "after", handler: "define", checks: ["glossary", "renderer"] }),

  tool({ id: "outline-under", label: "Outline under it", hint: "bullets", group: "Write", places: ["heading"], instruction: "Write a short bullet outline of what the section under this heading should cover, given the rest of the draft.", scope: "after" }),
  tool({ id: "draft-under", label: "Draft the section", hint: "", group: "Write", places: ["heading"], instruction: "Draft the section under this heading, matching the draft's voice and depth.", scope: "after" }),
  tool({ id: "transition", label: "Transition", hint: "the bridge between two selected sections", group: "Clarity", places: ["heading", "paragraph"], instruction: "Write one or two sentences that bridge from the end of the previous section into the next section's heading. Insert nothing else.", scope: "after", handler: "transition" }),

  tool({ id: "run-block", label: "Run it and show the result", hint: "twice in the sandbox; timings are indicative", group: "Code", places: ["code"], instruction: "Run the code block under the caret in the sandbox, twice, and report whether it passes, fails or differs between runs. Change nothing.", scope: "after", output: "panel", checks: ["runner"], cost: "local", handler: "run-block", modelFree: true }),
  tool({ id: "explain-code", label: "Explain it line by line", hint: "", group: "Code", places: ["code"], instruction: "Explain this code block line by line in plain prose, as the paragraph that follows it.", scope: "after", checks: ["renderer", "quoted"] }),
  tool({ id: "add-test", label: "Add a test", hint: "same language", group: "Code", places: ["code"], instruction: "Write a test for this code block, in the same language, in a fenced code block.", scope: "after" }),
  tool({ id: "add-benchmark", label: "Write a benchmark", hint: "timings are indicative", group: "Code", places: ["code"], instruction: "Write a benchmark for this code block, in the same language, in a fenced code block, using only the standard library and only names the block declares, and say in one sentence after it that its timings are only indicative.", scope: "after" }),
  tool({ id: "code-variants", label: "Show two variants in tabs", hint: "block", group: "Code", places: ["code"], instruction: "Show this code as two variants (for example two approaches or two languages) in a :::tabs block, with a one-line explanation in each tab.", scope: "block" }),
  tool({
    id: "state-matrix",
    label: "Missing states and edge cases",
    hint: "empty, loading, error, boundary, concurrent, offline, as a table",
    group: "Structure",
    places: ["code", "paragraph"],
    instruction:
      "List the states and edge cases this code or description does not yet handle or mention (empty, loading, error, boundary values, concurrent use, offline) as a :::matrix table with the columns State, What happens and What to show or do. Use only what the code or text makes possible; mark anything you are unsure of as a question. Answer with the matrix only.",
    scope: "after",
    cost: "model",
  }),
  tool({ id: "complexity-note", label: "Add a complexity note", hint: "time and space, marked as an estimate", group: "Code", places: ["code"], instruction: "Write a short note after this code block with its time and space complexity, and say plainly that it is an estimate, not a measurement.", scope: "after", handler: "complexity", checks: ["quoted"] }),
  tool({ id: "command-explainer", label: "Explain the command", hint: "flag by flag", group: "Code", places: ["code"], needsSelection: true, instruction: "Explain the selected shell command flag by flag in a short list after the block, using only flags that appear in the selection. If the selection is not a shell command, say so in one sentence.", scope: "after", handler: "command", checks: ["quoted"] }),
  tool({ id: "regex-explainer", label: "Explain the regular expression", hint: "part by part", group: "Code", places: ["code"], needsSelection: true, instruction: "Explain the selected regular expression part by part in a short list after the block, with two example strings it matches and one it does not. If the selection is not a regular expression, say so in one sentence.", scope: "after", handler: "regex", checks: ["regex-run", "quoted"] }),
  tool({ id: "types-diagram", label: "Types to diagram", hint: "Rust structs and enums as a class diagram, parsed", group: "Code", places: ["code"], instruction: "Draw the Rust structs and enums in this code block as a :::mermaid class diagram: one class per type with its fields, an enumeration for each enum, and an arrow wherever a field names another type in the block. Use only types the block declares. Answer with the diagram only.", scope: "after", handler: "types-diagram", cost: "local", checks: ["parse", "mermaid-lint"] }),
  tool({ id: "version-stamp", label: "Version stamp", hint: "Tested with the packages this code imports", group: "Code", places: ["code"], instruction: "Write one line after this code block, \"Tested with\" followed by each package the code imports and the version only where the code or the draft states it. Name no version you cannot see.", scope: "after", handler: "version-stamp", cost: "local", checks: ["package-info"] }),
  tool({ id: "error-decoder", label: "Error decoder", hint: "what an error means and the fix as a diff", group: "Code", places: ["code"], instruction: "The selection is a compiler or runtime error message. Explain it in two to four plain sentences: what it says, what usually causes it and what to change. If the selection is code and not an error, say that an error message is needed.", scope: "after", output: "panel", handler: "error-decoder", checks: ["quoted"] }),
  WRITE_BEFORE,

  tool({ id: "list-steps", label: "Turn it into numbered steps", hint: "", group: "Structure", places: ["list"], instruction: "Turn this list into a numbered procedure, one clear step each, keeping every item.", keepsWords: true, scope: "block" }),
  tool({ id: "list-matrix", label: "Turn it into a table", hint: "matrix", group: "Structure", places: ["list"], instruction: "Turn this list into a :::matrix table with sensible columns.", keepsWords: true, scope: "block" }),
  tool({ id: "list-cards", label: "Turn it into cards", hint: "block", group: "Structure", places: ["list"], instruction: "Turn this list into a :::cards block, one card per item.", keepsWords: true, scope: "block" }),

  tool({ id: "table-summary", label: "Summarise the table", hint: "a paragraph after it", group: "Structure", places: ["table"], instruction: "Write a short paragraph after this table that says what it shows and the one thing to take from it.", scope: "after" }),
  tool({ id: "table-matrix", label: "Style it as a matrix", hint: "block", group: "Structure", places: ["table"], instruction: "Wrap this table in the :::matrix directive, unchanged.", keepsWords: true, scope: "block" }),

  tool({ id: "write-after", label: "Write the next paragraph", hint: "", group: "Write", places: ["directive", "other"], instruction: "Write the paragraph that should follow this block.", scope: "after" }),

  tool({ id: "cite-this", label: "Cite this", hint: "a link, DOI or arXiv id becomes a reference, tied to the passage", group: "Evidence", places: ["paragraph", "heading", "list"], needsSelection: true, instruction: "Cite the source named in the selected text (a link, a DOI or an arXiv id): write one short sentence after this paragraph that links to it, using only the address in the selection.", scope: "after", output: "note", cost: "local", checks: ["parse", "renderer"], handler: "cite" }),
  tool({ id: "title-lab", label: "Title and hook lab", hint: "five titles and openings, lengths measured", group: "Structure", places: "document", instruction: LAB_INSTRUCTION, scope: "start", output: "panel", checks: ["length"], handler: "title-lab", chip: true }),
  tool({ id: "tldr", label: "TL;DR", hint: "a short summary callout for the top", group: "Structure", places: "document", instruction: "Write a :::callout note titled \"TL;DR\" for the top of this post: one sentence, then at most three bullets, using only what the post says.", scope: "start", checks: ["length", "renderer"], handler: "tldr", chip: true }),

  tool({
    id: "make-visual",
    label: "Make it visual",
    hint: "two or three layouts, drawn live",
    group: "Visual",
    places: ["paragraph", "heading", "list", "table", "directive", "other"],
    instruction: "Suggest two or three ways to lay this section out with blocks the site already has (cards, a matrix, tabs, a timeline), say which fits best and why, and do not rewrite the text. The editor draws the layouts live.",
    scope: "block",
    output: "panel",
    cost: "model",
    handler: "visual",
  }),
  tool({
    id: "make-post-visual",
    label: "Make the whole post visual",
    hint: "layouts for the post as a whole",
    group: "Visual",
    places: "document",
    instruction: "Suggest two or three ways to lay the whole post out with blocks the site already has, say which fits best and why, and do not rewrite the text. The editor draws the layouts live.",
    scope: "start",
    output: "panel",
    cost: "model",
    handler: "visual",
  }),
  tool({
    id: "test-blocks",
    label: "Test all blocks",
    hint: "runs each runnable code block twice in the sandbox",
    group: "Code",
    places: "document",
    instruction: "Run every code block marked runnable in the sandbox, twice each, and report which pass, fail or give different output on the second run. Change nothing.",
    scope: "start",
    output: "panel",
    checks: ["runner"],
    cost: "local",
    handler: "test-blocks",
    modelFree: true,
  }),
  tool({
    id: "repurpose",
    label: "One post, four channels",
    hint: "an X thread, LinkedIn, a newsletter blurb and a Dev.to copy to paste",
    group: "Structure",
    places: "document",
    instruction:
      "Write an X thread (four to eight tweets of at most 260 characters), a LinkedIn post (at most 1500 characters) and a newsletter blurb (at most 500 characters) for this post, using only what the post says and adding no link. Label each part. Change nothing in the post.",
    scope: "start",
    output: "panel",
    checks: ["length", "facts-kept"],
    cost: "model",
    handler: "repurpose",
  }),
  tool({
    id: "clean-svg",
    label: "Clean this SVG",
    hint: "removes editor leftovers, uses theme colours, names the parts",
    group: "Visual",
    places: ["directive", "code", "other"],
    instruction:
      "Clean the SVG in this block: remove editor metadata, scripts and styles, use the theme variables (var(--acc), var(--fnc), var(--dim)) instead of raw colours, give the parts ids like node-api and edge-api-db, and add a <title> and <desc>. Keep the drawing's shapes and text. Answer with the block only.",
    scope: "block",
    output: "panel",
    cost: "local",
    handler: "clean-svg",
    modelFree: true,
    needsDrawing: true,
  }),
  tool({
    id: "animate-diagram",
    label: "Animate this diagram",
    hint: "steps a reader controls, with a timeline to scrub",
    group: "Visual",
    places: ["directive", "other"],
    instruction:
      "Order what happens, one step at a time, to the parts of this diagram to explain the paragraph above it. Name the parts by their ids (node-…, edge-…); each step shows, hides, dims or moves them. Answer with the steps as JSON only.",
    scope: "block",
    output: "panel",
    cost: "model",
    handler: "animate-diagram",
    needsDrawing: true,
  }),
  tool({
    id: "visual-pass",
    label: "Visual pass",
    hint: "up to three places a richer block would help",
    group: "Visual",
    places: "document",
    instruction: "Name up to three places in the post where a richer block (a matrix, cards, a timeline, a numbered list) would help and which block to use, and say whether a diagram or a cover is missing. Change nothing.",
    scope: "start",
    output: "panel",
    cost: "model",
    handler: "visual-pass",
  }),
  tool({
    id: "split-series",
    label: "Split into a series",
    hint: "parts cut at headings, made as drafts",
    group: "Structure",
    places: "document",
    instruction: "Propose how to split this long post into a series: the parts, cut at its headings, a title for each, and the recap that opens each part. Make nothing.",
    scope: "start",
    output: "panel",
    cost: "model",
    handler: "split",
  }),
];

/** The tools that are the selection strip's and the tooltip's buttons, in order. */
export const STRIP_TOOLS: Tool[] = TOOLS.filter((tool) => tool.strip);

/** The tool with this id, for the places that were handed an id (the assistant's `editor.run_tool`, a saved rewrite). */
export function toolById(id: string): Tool | undefined {
  return TOOLS.find((tool) => tool.id === id);
}

/** What the AI tab's chat chips ask: the chip's label, which is also what the thread shows, and the question the assistant is sent. */
export const CHAT_PROMPTS = [
  { label: "Posts to link", prompt: "Which of my other posts and wiki pages should this draft link to, and where? Name each page and the sentence it belongs after." },
  { label: "Check the code claims", prompt: "Check the technical claims and the code in this draft. List anything wrong or misleading, quoting the sentence or line, and say what is right instead." },
  { label: "Suggest an outline", prompt: "Suggest an outline for this draft: the headings in order, each with one line on what it should cover. Point out sections that are missing or out of order." },
] as const;

/** True when `tool` applies in a place of this kind. */
export function appliesAt(tool: Tool, kind: CaretKind): boolean {
  return tool.places === "document" || tool.places.includes(kind);
}

const PLACE_NAME: Record<CaretKind, string> = {
  empty: "an empty line",
  paragraph: "a paragraph",
  heading: "a heading",
  code: "a code block",
  list: "a list",
  table: "a table",
  directive: "a block",
  other: "a block",
};

export type ToolState = { tool: Tool; enabled: boolean; why: string };

/** Every tool with whether it can run here and, when it cannot, what it needs (the Tools tab greys these out and says why). */
export function toolStates(kind: CaretKind, selected: boolean): ToolState[] {
  return TOOLS.map((tool) => {
    if (!appliesAt(tool, kind)) return { tool, enabled: false, why: `needs ${tool.places === "document" ? "a document" : PLACE_NAME[tool.places[0]]}` };
    if (tool.needsSelection && !selected) return { tool, enabled: false, why: "needs selected text" };
    return { tool, enabled: true, why: "" };
  });
}

/** The tools that can run here, in list order: what the tooltip's Tools menu offers. */
export function toolsFor(kind: CaretKind, selected: boolean): Tool[] {
  return toolStates(kind, selected).filter((state) => state.enabled).map((state) => state.tool);
}
