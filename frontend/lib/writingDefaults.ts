import { authed } from "./admin/client";

/** What a new post starts with and how the editor saves it. Mirrors `backend/src/domain/writing_defaults.rs`. */
export type Autosave = "2.5" | "5" | "10";

export type WritingDefaults = {
  /** A topic key a new post starts in, or `null`. */
  default_topic: string | null;
  /** Markdown a new post's body starts with; empty starts blank. */
  new_post_template: string;
  autosave: Autosave;
};

export const DEFAULT_WRITING_DEFAULTS: WritingDefaults = { default_topic: null, new_post_template: "", autosave: "2.5" };

export const TEMPLATE_LIMIT = 4000;

/** Seconds as the editor's timer wants them. */
export const autosaveMs = (autosave: Autosave): number => Number(autosave) * 1000;

export async function fetchWritingDefaults(): Promise<WritingDefaults> {
  return { ...DEFAULT_WRITING_DEFAULTS, ...((await (await authed("/api/admin/writing-defaults")).json()) as Partial<WritingDefaults>) };
}

/** Rejects with the server's reason (a topic key that is not one, a template that is too long). */
export async function saveWritingDefaults(defaults: WritingDefaults): Promise<void> {
  await authed("/api/admin/writing-defaults", { method: "PUT", body: JSON.stringify(defaults) });
}
