import { authed } from "./client";

/** What a generated picture is for (board A5, N15): the provider is asked for a size that crops to it. */
export type ImageKind = "header" | "inline";

export interface ImageSettings {
  on: boolean;
  daily_cap: number;
  base_url: string | null;
  model: string;
  cost_cents_each: number;
  /** Last four characters of the stored key, never the key. */
  key_hint: string | null;
  used_today: number;
}

export interface ImageSettingsUpdate {
  on: boolean;
  daily_cap: number;
  base_url: string | null;
  model: string;
  cost_cents_each: number;
  /** Left out keeps the stored key; an empty string clears it. */
  api_key?: string;
}

export interface Picture {
  mime: string;
  base64: string;
}

export interface Generated {
  options: Picture[];
  /** The prompt as sent, after the secret scrubber. */
  prompt: string;
  used: number;
  limit: number;
  cost_cents_each: number;
}

export const adminGetImageSettings = async (): Promise<ImageSettings> => (await authed("/api/admin/ai/images/settings")).json();

export async function adminPutImageSettings(update: ImageSettingsUpdate): Promise<void> {
  await authed("/api/admin/ai/images/settings", { method: "PUT", body: JSON.stringify(update) });
}

export async function generateImages(prompt: string, kind: ImageKind, count: number): Promise<Generated> {
  return (await authed("/api/admin/ai/images/generate", { method: "POST", body: JSON.stringify({ prompt, kind, count }) })).json();
}

export async function acceptImage(picture: Picture, prompt: string): Promise<string> {
  const reply = await authed("/api/admin/ai/images/accept", { method: "POST", body: JSON.stringify({ base64: picture.base64, prompt }) });
  return ((await reply.json()) as { url: string }).url;
}

/** The pixel size asked for, matching the server's `ImageKind::size`. */
export const SIZES: Record<ImageKind, { width: number; height: number }> = {
  header: { width: 1536, height: 1024 },
  inline: { width: 1024, height: 1024 },
};

export const sizeLabel = (kind: ImageKind): string => `${kind} · ${SIZES[kind].width} × ${SIZES[kind].height}`;

export interface StyleRule {
  id: string;
  label: string;
  /** The sentence added to the prompt while the chip is on. */
  sentence: string;
}

/** The four rules of the board; all start on. */
export const STYLE_RULES: StyleRule[] = [
  { id: "design", label: "Design language", sentence: "Flat shapes, two or three colours, a quiet technical illustration." },
  { id: "themes", label: "Safe in light and dark", sentence: "It must read on both a light and a dark page: no pure white or pure black background." },
  { id: "no-text", label: "No text in the picture", sentence: "Do not put any text, letters or numbers in the picture." },
  { id: "crop", label: "Crop to the cover ratio", sentence: "Keep the subject in the middle third so a crop to the cover ratio keeps it." },
];

/** How much of the draft's own words go into the prompt: a picture does not need the whole paragraph. */
const SUBJECT_WORDS = 60;

/** What the picture should show, from the selected text (or the paragraph at the caret), else the title and summary. */
export function pictureSubject(source: { selection: string; paragraph: string; title: string; summary: string }): string {
  const first = [source.selection, source.paragraph, [source.title, source.summary].filter(Boolean).join(". ")].find((text) => text.trim().length > 0) ?? "";
  return first.trim().split(/\s+/).slice(0, SUBJECT_WORDS).join(" ");
}

/** The prompt shown on the card: the subject, then each rule that is on. */
export function buildPrompt(subject: string, rules: StyleRule[]): string {
  const lead = subject.trim() ? `An illustration for a technical article. It shows: ${subject.trim()}` : "";
  return [lead, ...rules.map((rule) => rule.sentence)].filter(Boolean).join(" ");
}

/** Alt text drafted from the prompt: its subject sentence, without the framing and the rules. */
export function altFromPrompt(prompt: string): string {
  const subject = prompt.replace(/^An illustration for a technical article\.\s*It shows:\s*/i, "");
  const sentence = subject.split(/(?<=[.!?])\s+/)[0] ?? "";
  return sentence.replace(/[.!?]+$/, "").slice(0, 200).trim();
}

export type Gate = { state: "ready" } | { state: "off" } | { state: "no-key" } | { state: "limit"; used: number; cap: number };

/** Why the raster options are not offered, in the order the board lists the states. */
export function gate(settings: ImageSettings): Gate {
  if (!settings.on) return { state: "off" };
  if (!settings.key_hint) return { state: "no-key" };
  if (settings.used_today >= settings.daily_cap) return { state: "limit", used: settings.used_today, cap: settings.daily_cap };
  return { state: "ready" };
}

/** "4 ¢", "0.5 ¢": the price of one picture the way the card words it. */
export const centsWords = (cents: number): string => `${Number.isInteger(cents) ? cents : cents.toFixed(1)} ¢`;

/** How many pictures a request may ask for without passing the cap. */
export const affordable = (settings: ImageSettings, wanted: number): number => Math.max(0, Math.min(wanted, settings.daily_cap - settings.used_today));

/** A data URL for a picture, to show it before it is filed anywhere. */
export const pictureSrc = (picture: Picture): string => `data:${picture.mime};base64,${picture.base64}`;
