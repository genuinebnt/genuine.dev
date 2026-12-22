/**
 * The copy of unsaved typing kept on this device and offered back when the document is opened again: the words and the
 * things chosen about the post (tags, cover, topic, series) that would otherwise be lost with them.
 */
import type { EditorAutosavePayload } from "../siteExtras";
import type { EditorFields } from "./formState";

/** The fields besides the body that the copy carries. */
const KEPT = ["title", "summary", "tags", "topic", "coverImage", "coverAlt", "coverFocus", "cover", "seriesName", "seriesPart", "seriesLabel"] as const;

export type KeptFields = Pick<EditorFields, (typeof KEPT)[number]>;

export function localCopy(fields: EditorFields, body: string, savedAt: number): EditorAutosavePayload {
  const kept = Object.fromEntries(KEPT.map((key) => [key, fields[key]])) as KeptFields;
  return { ...kept, slug: fields.slug, body, savedAt };
}

/** What the copy puts back. A copy written before a field was kept leaves that field as it is. */
export function fieldsInCopy(copy: EditorAutosavePayload): Partial<KeptFields> {
  return Object.fromEntries(KEPT.filter((key) => copy[key] !== undefined).map((key) => [key, copy[key]])) as Partial<KeptFields>;
}

/** Whether the copy holds anything the opened document does not: otherwise there is nothing to offer. */
export function differsFrom(copy: EditorAutosavePayload, fields: EditorFields, body: string): boolean {
  if (copy.body !== body) return true;
  return Object.entries(fieldsInCopy(copy)).some(([key, value]) => JSON.stringify(value) !== JSON.stringify(fields[key as keyof KeptFields]));
}
