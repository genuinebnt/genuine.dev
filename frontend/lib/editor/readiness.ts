/** What a document still lacks before it is ready to publish, each with the field that fixes it (Refresh30, M312). */
import { groupChecks, type Check, type EditableField } from "./checks";

export type Missing = {
  id: string;
  /** What the jump link says. */
  label: string;
  /** The field the link takes the author to. */
  field: EditableField;
};

export type ReadinessInput = { kind: string; summary: string; topic: string; tagCount: number; coverImage: string | null; coverAlt: string };

/** In the order the Document tab lists them. A cover itself is optional; once there is one, it needs its alt text. */
export function missingBeforePublish(input: ReadinessInput): Missing[] {
  const missing: Missing[] = [];
  if (input.coverImage && !input.coverAlt.trim()) missing.push({ id: "cover-alt", label: "Cover alt text", field: "coverAlt" });
  if (!input.summary.trim()) missing.push({ id: "summary", label: "Summary", field: "summary" });
  if (input.kind === "post" && !input.topic) missing.push({ id: "topic", label: "Topic", field: "topic" });
  if (input.kind === "post" && input.tagCount === 0) missing.push({ id: "tags", label: "Tags", field: "tags" });
  return missing;
}

/** The one answer to "is it ready?", said the same in the Document tab, the Checks tab and the publish dialog. */
export type Readiness = { label: string; /** What was found, for a heading that already says "ready". */ detail: string; tone: string; blockers: number; advice: number; notes: number };

export function readinessOf(checks: Check[]): Readiness {
  const groups = groupChecks(checks);
  const [blockers, advice, notes] = [groups.blockers.length, groups.warnings.length, groups.notes.length];
  const found = [blockers && `${blockers} must be fixed`, advice && `${advice} to look at`].filter(Boolean);
  const detail = [...found, notes && `${notes} note${notes === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
  const label = found.length ? detail : ["ready", detail].filter(Boolean).join(" · ");
  return { label, detail, tone: blockers ? "var(--bad)" : advice ? "var(--warn)" : "var(--grn)", blockers, advice, notes };
}

/** Which section of the Document tab holds each field, so a jump link can open it first. */
export const FOLD_OF_FIELD: Record<Missing["field"], string> = {
  coverAlt: "tags",
  summary: "describe",
  topic: "describe",
  tags: "tags",
  title: "address",
  slug: "address",
  cover: "tags",
  coverart: "coverart",
};
