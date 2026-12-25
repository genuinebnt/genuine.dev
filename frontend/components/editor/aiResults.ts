/**
 * What the AI tab's tools have answered (EditorRoom.dc.html section 2): a list, newest first, so a new answer never takes the
 * place of one still being read. Opening one folds the others to a line each; a folded card stays mounted and keeps working.
 */
import type { ReviewReader } from "../../lib/admin/client";
import type { CodeHandler } from "../../lib/editor/tools";
import type { CodeContext } from "./useEditorSession";

type Range = { from: number; to: number };

/** A card a tool opens in the AI tab. Each runs its own request when it mounts. */
export type AiResultRequest =
  | { kind: "review" | "links" | "claims" | "contradictions" | "metadata" | "cut" | "images" | "questions" | "series" }
  | { kind: "reader"; reader: ReviewReader }
  | { kind: "tighten"; section: Range; heading: string }
  | { kind: "define"; term: string; after: number; definition?: string }
  | { kind: "title-lab" | "tldr" | "repurpose" }
  | { kind: "diagram-spec"; source: string; after: number }
  /** A photo of a sketch, made into the block that shows it; it goes in the place of an empty line, or after the block the cursor is in. */
  | { kind: "photo-drawing"; place: { from: number; to: number } }
  | { kind: "animate-diagram"; svg: string; block: Range; source: string }
  | { kind: "code-tool"; tool: CodeHandler; code: CodeContext }
  | { kind: "clean-svg"; block: Range; markdown: string };

/** `run` names one opening of a tool: pressing it again is a new run, which starts the card afresh. */
export type AiResult = AiResultRequest & { run: number; folded: boolean };

/** Two answers of one kind stay apart only where they answer different things: another reader, another code tool, another term. */
function subjectOf(request: AiResultRequest): string {
  switch (request.kind) {
    case "reader":
      return `reader ${request.reader}`;
    case "code-tool":
      return `code-tool ${request.tool}`;
    case "define":
      return `define ${request.term}`;
    case "tighten":
      return `tighten ${request.heading}`;
    default:
      return request.kind;
  }
}

export function withResult(results: AiResult[], request: AiResultRequest, run: number): AiResult[] {
  const others = results.filter((result) => subjectOf(result) !== subjectOf(request));
  return [{ ...request, run, folded: false }, ...others.map((result) => ({ ...result, folded: true }))];
}

export const withFolded = (results: AiResult[], run: number, folded: boolean): AiResult[] => results.map((result) => (result.run === run ? { ...result, folded } : result));

export const without = (results: AiResult[], runs: ReadonlySet<number>): AiResult[] => results.filter((result) => !runs.has(result.run));
