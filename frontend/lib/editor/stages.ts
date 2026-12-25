/**
 * The AI tab's tools for the whole post, by what the author is doing (EditorRoom.dc.html section 2): getting words down,
 * making them read well, making them true, sending them out. Tools for the block the caret is in are the Tools tab's. A tool
 * that is in the registry takes its name, hint and cost from there, so the two never disagree.
 */
import { toolById, type Cost } from "./tools";

export type Stage = "draft" | "revise" | "check" | "publish";

export const STAGES: { id: Stage; label: string; doing: string; more: string }[] = [
  { id: "draft", label: "Draft", doing: "Getting words down", more: "for drafting" },
  { id: "revise", label: "Revise", doing: "Making it read well", more: "for revising" },
  { id: "check", label: "Check", doing: "Making it true", more: "for checking" },
  { id: "publish", label: "Publish", doing: "Sending it out", more: "for publishing" },
];

/** What a run costs, in the one word a tool's row has room for. */
export const COST_WORD: Record<Cost, string> = { local: "free", cheap: "small", model: "model" };

export type StageTool = {
  /** The tool's `/` command too. */
  id: string;
  label: string;
  hint: string;
  icon: string;
  tone: string;
  cost: Cost;
  /** Works with no assistant set up. */
  modelFree: boolean;
};

const own = (id: string, label: string, hint: string, icon: string, tone: string, cost: Cost = "model"): StageTool => ({ id, label, hint, icon, tone, cost, modelFree: cost === "local" });

function registered(id: string, icon: string, tone: string): StageTool {
  const tool = toolById(id);
  if (!tool) throw new Error(`The AI tab lists “${id}”, which is not a tool`);
  return { id, label: tool.label, hint: tool.hint, icon, tone, cost: tool.cost, modelFree: tool.modelFree ?? false };
}

const VIO = "var(--vio)";
const ACC = "var(--acc)";
const FNC = "var(--fnc)";
const GRN = "var(--grn)";

export const STAGE_TOOLS: Record<Stage, StageTool[]> = {
  draft: [
    own("outline", "Suggest an outline", "headings in order, one line each", "☰", ACC),
    own("continue-writing", "Continue writing", "from the cursor, Tab to keep", "✎", VIO),
    registered("title-lab", "T", ACC),
    registered("make-post-visual", "▣", VIO),
    own("photo-drawing", "From a photo or a sketch", "a diagram, chart, table and more", "◱", GRN),
    own("pictures", "Pictures", "drawn as SVG, or made, with alt text", "▧", GRN, "local"),
  ],
  revise: [
    own("review", "Review the whole draft", "every section, fixes one by one", "✦", VIO),
    own("tighten-section", "Tighten this section", "the section the cursor is in", "⇥⇤", VIO),
    own("cut", "Cut to a length", "what to cut to reach N words", "N", VIO),
    registered("clarity-pass", "≈", VIO),
    registered("style-pass", "S", VIO),
    registered("consistency", "=", VIO),
    registered("visual-pass", "▣", VIO),
    registered("split-series", "⫽", ACC),
  ],
  check: [
    own("claims", "Check claims", "no figure or source; can read the code too", "?", FNC, "local"),
    own("contradictions", "Check against my other posts", "where two posts disagree", "⇄", FNC, "local"),
    own("series-continuity", "Check against its series", "the recap, the next line and shared names", "⋯", FNC),
    own("read-as", "Read it as…", "a skimmer · a newcomer · an AI reader", "◉", VIO),
    own("reader-questions", "Reader questions", "what a reader would still ask", "Q", VIO),
    registered("test-blocks", ">_", GRN),
  ],
  publish: [
    own("open-checks", "Open Checks", "every check, with its fix", "✓", GRN, "local"),
    own("links", "Suggest links", "your posts and wiki, placed for you", "⟦⟧", FNC),
    own("metadata", "Check metadata", "title, tags, summary, alt text", "#", ACC),
    registered("tldr", "≡", ACC),
    registered("repurpose", "4", VIO),
  ],
};

/** The stage that holds the tool with this id. */
export const stageOf = (id: string) => STAGES.find((stage) => STAGE_TOOLS[stage.id].some((tool) => tool.id === id));

const STORE = "editor-ai-stage";
const KEPT = 60;

/** The posts' last stages, newest last. Storage that is blocked or unreadable counts as none remembered. */
function remembered(): [slug: string, stage: Stage][] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(kept) ? kept.filter((entry) => Array.isArray(entry) && STAGES.some((stage) => stage.id === entry[1])) : [];
  } catch {
    return [];
  }
}

/** The stage last used in this post; a post never worked on here opens on Draft. */
export const stageFor = (slug: string): Stage => remembered().find(([known]) => known === slug)?.[1] ?? "draft";

export function rememberStage(slug: string, stage: Stage): void {
  if (!slug) return;
  try {
    localStorage.setItem(STORE, JSON.stringify([...remembered().filter(([known]) => known !== slug), [slug, stage]].slice(-KEPT)));
  } catch {
    // Storage is blocked: the stage holds until the editor closes.
  }
}
