/** The editor's tools as `/` commands of the assistant's composer: each runs what its button runs, and says what it makes and costs. */
import type { Cost, OutputKind, Tool } from "./tools";

const MAKES: Record<OutputKind, string> = { diff: "a diff", insert: "adds a block", note: "a note", panel: "opens a card" };

export const COSTS: Record<Cost, string> = { local: "no model", cheap: "one small call", model: "model" };

/** Cost and result first, so a narrow menu cuts the description rather than them. */
export const toolHint = (tool: Tool): string => `${MAKES[tool.output]}, ${COSTS[tool.cost]} · ${tool.label}: ${tool.hint}`;
