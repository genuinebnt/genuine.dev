/** What the Document tab holds and where, so a setting can be found by name and a jump link knows which section to open. */
import type { Suggestion } from "../search/suggest";
import type { EditableField } from "./checks";

/** The tab's closed-by-default sections; a setting with no section is always in sight. */
export type DocumentSection = "cover" | "readers" | "publish" | "seo" | "ctf" | "references" | "more-like-this";

export type DocumentSetting = {
  name: string;
  /** The id of the control, or of the section's heading when the section is the thing to find. */
  id: string;
  section: DocumentSection | null;
  /** Other words people call it. */
  words: string[];
};

/** The id a field of the document has in the form. */
export const fieldId = (field: EditableField) => `ed-f-${field}`;
/** The id of a section's heading. */
export const sectionHeadingId = (section: string) => `ed-fold-${section}`;

const SECTION_OF_FIELD: Partial<Record<EditableField, DocumentSection>> = { cover: "cover", coverAlt: "cover", coverart: "cover" };

export function sectionOfField(field: EditableField): DocumentSection | null {
  return SECTION_OF_FIELD[field] ?? null;
}

/** The settings a document of this kind has, in the order the tab shows them. */
export function documentSettings({ kind, status, hasPicture }: { kind: string; status: string; hasPicture: boolean }): DocumentSetting[] {
  const post = kind === "post";
  const setting = (name: string, id: string, section: DocumentSection | null, ...words: string[]): DocumentSetting => ({ name, id, section, words });
  return [
    setting("Cover picture", fieldId("cover"), "cover", "image", "upload", "photo"),
    ...(hasPicture ? [setting("Cover alt text", fieldId("coverAlt"), "cover", "image", "description", "accessibility")] : []),
    ...(post ? [setting("Cover drawing", fieldId("coverart"), "cover", "animation", "motion", "art"), setting("Cover words", "ed-f-glyph", "cover", "code", "glyph")] : []),
    setting("Address", fieldId("slug"), null, "slug", "url", "link", "path"),
    setting("Kind", "ed-f-kind", null, "til", "wiki", "page", "post", "type"),
    setting("Topic", fieldId("topic"), null, "category"),
    ...(post ? [setting("Series", "ed-f-series", null, "part")] : []),
    ...(kind === "wiki" ? [setting("Book", "ed-f-book", null, "wiki", "chapter", "parent")] : []),
    setting("Tags", fieldId("tags"), null, "keywords"),
    setting("Summary", fieldId("summary"), null, "description", "excerpt"),
    ...(post
      ? [
          setting("Level", "ed-f-level", "readers", "difficulty", "beginner", "advanced"),
          setting("Maturity", "ed-f-maturity", "readers", "seedling", "evergreen", "budding"),
          setting("Read first", "ed-f-readfirst", "readers", "prerequisites", "before"),
          ...(status === "draft" ? [setting("Due date", "ed-f-due", "publish", "deadline", "calendar")] : []),
        ]
      : []),
    setting("Word goal", "ed-f-goal", "publish", "target", "length"),
    ...(post ? [setting("Email subscribers", "ed-f-email", "publish", "newsletter")] : []),
    setting("Feature on home", "ed-f-featured", "publish", "pin", "front"),
    setting("Search description", "ed-f-metaDescription", "seo", "meta", "seo", "google"),
    setting("Share title", "ed-f-ogTitle", "seo", "social", "open graph"),
    setting("Share image", "ed-f-ogImage", "seo", "social", "open graph"),
    setting("Canonical address", "ed-f-canonical", "seo", "original", "crosspost"),
    setting("Hide from search engines", "ed-f-noindex", "seo", "noindex", "robots"),
    ...(post ? [setting("CTF event", "ed-f-ctfEvent", "ctf", "challenge", "capture the flag", "points", "platform"), setting("References", sectionHeadingId("references"), "references", "sources", "citations", "papers")] : []),
    setting("More like this", sectionHeadingId("more-like-this"), "more-like-this", "related", "similar"),
  ];
}

/** The settings as suggestions for the field that finds them. */
export function settingSuggestions(settings: DocumentSetting[]): Suggestion[] {
  return settings.map((setting) => ({ value: setting.name, keywords: setting.words }));
}
