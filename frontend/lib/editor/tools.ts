/**
 * The editor assistant's built-in tools, as one list (AGENT-PLAN §64.3). The `/ai` menu, the selection
 * tooltip's Tools menu and the right panel's Tools tab all read it, so a tool added here shows up in
 * all of them. A tool is data: where it applies, what it asks, and where its answer goes. No React and
 * no editor here, so the choices are testable.
 */

/** The kind of place the caret or selection is in, which decides what the assistant offers. */
export type CaretKind = "empty" | "paragraph" | "heading" | "code" | "list" | "table" | "directive" | "other";

/** Where a tool's answer goes: over the selection, over the whole block, after the block, or at the top of the document. */
export type ToolScope = "selection" | "block" | "after" | "start";

export type ToolGroup = "Write" | "Clarity" | "Structure" | "Code" | "Evidence";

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
};

const WRITE_BEFORE: Tool = {
  id: "write-before",
  label: "Write the paragraph before it",
  hint: "",
  group: "Write",
  places: ["code", "directive", "other"],
  instruction: "Write the paragraph that should come just before this block, leading into it. Do not repeat the block.",
  scope: "after",
};

/**
 * Every tool, in the order a menu shows them for a place. Ids are unique across the whole list.
 * Each instruction is one the composer already understands; the composer checks the answer with the renderer.
 */
export const TOOLS: Tool[] = [
  { id: "draft-section", label: "Draft this section", hint: "from the heading above", group: "Write", places: ["empty"], instruction: "Draft the section that belongs here, from the nearest heading above and the rest of the draft. Match its voice and depth.", scope: "after" },
  { id: "continue", label: "Continue from the last paragraph", hint: "", group: "Write", places: ["empty"], instruction: "Continue the draft from the paragraph above with the next paragraph or two.", scope: "after" },
  { id: "add-example", label: "Add an example", hint: "code or a small scenario", group: "Write", places: ["empty"], instruction: "Add a short, concrete example that illustrates the point just made above.", scope: "after" },

  { id: "tighten", label: "Tighten", hint: "same meaning, fewer words", group: "Clarity", places: ["paragraph"], instruction: "Tighten this paragraph. Keep every fact, its voice and its Markdown.", scope: "block" },
  { id: "expand", label: "Expand", hint: "a sentence or two more", group: "Clarity", places: ["paragraph"], instruction: "Expand this paragraph with a sentence or two more detail, in the same voice.", scope: "block" },
  { id: "explain-simply", label: "Explain it more simply", hint: "for a newcomer", group: "Clarity", places: ["paragraph"], instruction: "Rewrite this paragraph so a newcomer would follow it, without losing accuracy.", scope: "block" },
  { id: "to-callout", label: "Turn it into a callout", hint: "block", group: "Structure", places: ["paragraph"], instruction: "Turn this paragraph into the :::callout directive that fits it best (pick the tone), keeping its meaning.", scope: "block" },
  { id: "diagram-for", label: "Add a diagram for it", hint: "mermaid or SVG", group: "Structure", places: ["paragraph"], instruction: "Write a diagram that illustrates this paragraph: a :::mermaid block if it is nodes and edges, otherwise a small :::diagram SVG. Answer with the diagram only.", scope: "after" },
  { id: "define-term", label: "Define this term", hint: "an aside after the paragraph", group: "Clarity", places: ["paragraph"], needsSelection: true, instruction: "Write a one or two sentence definition of the selected term as an :::aside placed after this paragraph. Define only what the draft and the site already say it means.", scope: "after" },

  { id: "outline-under", label: "Outline under it", hint: "bullets", group: "Write", places: ["heading"], instruction: "Write a short bullet outline of what the section under this heading should cover, given the rest of the draft.", scope: "after" },
  { id: "draft-under", label: "Draft the section", hint: "", group: "Write", places: ["heading"], instruction: "Draft the section under this heading, matching the draft's voice and depth.", scope: "after" },
  { id: "transition", label: "Write the bridge into it", hint: "from the section before", group: "Clarity", places: ["heading"], instruction: "Write one or two sentences that bridge from the end of the previous section into this heading's section. Insert nothing else.", scope: "after" },

  { id: "explain-code", label: "Explain it line by line", hint: "", group: "Code", places: ["code"], instruction: "Explain this code block line by line in plain prose, as the paragraph that follows it.", scope: "after" },
  { id: "add-test", label: "Add a test", hint: "same language", group: "Code", places: ["code"], instruction: "Write a test for this code block, in the same language, in a fenced code block.", scope: "after" },
  { id: "code-variants", label: "Show two variants in tabs", hint: "block", group: "Code", places: ["code"], instruction: "Show this code as two variants (for example two approaches or two languages) in a :::tabs block, with a one-line explanation in each tab.", scope: "block" },
  { id: "complexity-note", label: "Add a complexity note", hint: "time and space, marked as an estimate", group: "Code", places: ["code"], instruction: "Write a short note after this code block with its time and space complexity, and say plainly that it is an estimate, not a measurement.", scope: "after" },
  { id: "command-explainer", label: "Explain the command", hint: "flag by flag", group: "Code", places: ["code"], needsSelection: true, instruction: "Explain the selected shell command flag by flag in a short list after the block, using only flags that appear in the selection. If the selection is not a shell command, say so in one sentence.", scope: "after" },
  { id: "regex-explainer", label: "Explain the regular expression", hint: "part by part", group: "Code", places: ["code"], needsSelection: true, instruction: "Explain the selected regular expression part by part in a short list after the block, with two example strings it matches and one it does not. If the selection is not a regular expression, say so in one sentence.", scope: "after" },
  WRITE_BEFORE,

  { id: "list-steps", label: "Turn it into numbered steps", hint: "", group: "Structure", places: ["list"], instruction: "Turn this list into a numbered procedure, one clear step each, keeping every item.", scope: "block" },
  { id: "list-matrix", label: "Turn it into a table", hint: "matrix", group: "Structure", places: ["list"], instruction: "Turn this list into a :::matrix table with sensible columns.", scope: "block" },
  { id: "list-cards", label: "Turn it into cards", hint: "block", group: "Structure", places: ["list"], instruction: "Turn this list into a :::cards block, one card per item.", scope: "block" },

  { id: "table-summary", label: "Summarise the table", hint: "a paragraph after it", group: "Structure", places: ["table"], instruction: "Write a short paragraph after this table that says what it shows and the one thing to take from it.", scope: "after" },
  { id: "table-matrix", label: "Style it as a matrix", hint: "block", group: "Structure", places: ["table"], instruction: "Wrap this table in the :::matrix directive, unchanged.", scope: "block" },

  { id: "write-after", label: "Write the next paragraph", hint: "", group: "Write", places: ["directive", "other"], instruction: "Write the paragraph that should follow this block.", scope: "after" },

  { id: "tldr", label: "TL;DR", hint: "a short summary callout for the top", group: "Structure", places: "document", instruction: "Write a :::callout note titled \"TL;DR\" for the top of this post: one sentence, then at most three bullets, using only what the post says.", scope: "start" },
];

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
