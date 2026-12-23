/**
 * What every AI request is told about the post it is for: its title, topic, promise and series, and the author's measured voice. The
 * server adds the owner's style sheet. Nothing from the draft's body is in it, so it goes even when only the selected block may be sent.
 */
import type { EditorFields } from "./formState";
import { readVoiceSample, sampleIsUsable, voiceInWords } from "./voice";

export type PostBrief = { title: string; slug?: string; summary?: string; tags?: string[]; kind?: string; series?: string; topic?: string; promise?: string; level?: string; voice?: string };

type Known = Pick<EditorFields, "title" | "slug" | "summary" | "tags" | "kind" | "seriesName" | "topic" | "promise" | "level">;

export function postBrief(fields: Known): PostBrief {
  const sample = readVoiceSample();
  return {
    title: fields.title,
    // What the request is written down against in Analytics → AI. The model is not told it.
    slug: fields.slug,
    summary: fields.summary,
    tags: fields.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    kind: fields.kind,
    series: fields.seriesName,
    topic: fields.topic,
    promise: fields.promise,
    level: fields.level,
    voice: sampleIsUsable(sample) ? voiceInWords(sample) : "",
  };
}
