/** What a post on the Calendar still lacks before it goes out (board 32, M334): the editor's own readiness list. */
import type { EditDoc } from "./admin/types";
import { missingBeforePublish, type Missing } from "./editor/readiness";

/** The fields the editor's Document tab asks for, read from the stored document. */
export function missingOfDoc(doc: EditDoc): Missing[] {
  const metadata = doc.metadata ?? {};
  const tags = Array.isArray(metadata.tags) ? metadata.tags.filter((tag) => typeof tag === "string" && tag.trim()) : [];
  return missingBeforePublish({
    kind: doc.kind,
    summary: doc.summary ?? "",
    topic: typeof metadata.topic === "string" ? metadata.topic : "",
    tagCount: tags.length,
    coverImage: doc.cover_image,
    coverAlt: typeof metadata.coverAlt === "string" ? metadata.coverAlt : "",
  });
}

/** "Summary and Tags", "Summary, Topic and Tags". */
export function listMissing(missing: Missing[]): string {
  const names = missing.map((item) => item.label);
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
