/** What a document still lacks before it is ready to publish, each with the field that fixes it (Refresh30, M312). */
import type { EditableField } from "./checks";

export type Missing = {
  id: string;
  /** What the jump link says. */
  label: string;
  /** The field the link takes the author to; `coverAlt` is the cover's alt text, which no check covers. */
  field: EditableField | "coverAlt";
};

export type ReadinessInput = { kind: string; summary: string; topic: string; tagCount: number; coverImage: string | null; coverAlt: string };

/** In the order the Document tab lists them. A cover itself is optional; once there is one, it needs its alt text. */
export function missingBeforePublish(input: ReadinessInput): Missing[] {
  const missing: Missing[] = [];
  if (input.coverImage && !input.coverAlt.trim()) missing.push({ id: "cover-alt", label: "Cover alt text", field: "coverAlt" });
  if (!input.summary.trim()) missing.push({ id: "summary", label: "Description", field: "summary" });
  if (input.kind === "post" && !input.topic) missing.push({ id: "topic", label: "Topic", field: "topic" });
  if (input.kind === "post" && input.tagCount === 0) missing.push({ id: "tags", label: "Tags", field: "tags" });
  return missing;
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
