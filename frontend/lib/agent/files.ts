/**
 * The files a message carries: which ones are taken, how each is named on screen, and the calls that keep, open and forget
 * one. A file is private to its conversation; the server reads its bytes again and has the last word on what it is.
 */

import { authed, uploadForm } from "../admin/client";
import { formatBytes } from "../admin/analytics";

/** A file the server keeps for a message. */
export type SentFile = { id: string; name: string; media_type: string; bytes: number };

export const MAX_FILES = 6;
const MB = 1024 * 1024;
const MAX_PDF_BYTES = 10 * MB;
const MAX_TEXT_BYTES = 100_000;
/** A photo is made smaller before it is sent, so this only stops what a browser could not open. */
const MAX_PICTURE_BYTES = 60 * MB;

const TEXT_EXTENSIONS = /\.(txt|md|mdx|markdown|csv|tsv|json|ya?ml|toml|log|rs|ts|tsx|js|jsx|mjs|py|go|java|kt|swift|c|h|cpp|hpp|html|css|scss|sql|sh|xml|svg)$/i;

/** What the file picker offers. HEIC is left out on purpose: iOS then hands over a JPEG of the photo. */
export const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,application/pdf,text/*,.pdf,.md,.csv,.tsv,.json,.yml,.yaml,.toml,.log,.rs,.ts,.tsx,.js,.jsx,.py,.go,.java,.c,.h,.cpp,.css,.scss,.sql,.sh,.svg";

type Chosen = { name: string; type: string; size: number };

const isSvg = (file: { name: string; type: string }) => file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
export const isPicture = (file: { name: string; type: string }) => file.type.startsWith("image/") && !isSvg(file);
const isPdf = (file: Chosen) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
const isText = (file: Chosen) => file.type.startsWith("text/") || file.type === "application/json" || isSvg(file) || TEXT_EXTENSIONS.test(file.name);

/** Why a file cannot be attached, or null when it can. */
export function refuseFile(file: Chosen, already: number): string | null {
  if (already >= MAX_FILES) return `Up to ${MAX_FILES} files to a message.`;
  const [max, words] = isPicture(file) ? [MAX_PICTURE_BYTES, "60 MB"] : isPdf(file) ? [MAX_PDF_BYTES, "10 MB"] : isText(file) ? [MAX_TEXT_BYTES, "100 KB"] : [0, ""];
  if (max === 0) return `${file.name} is not a picture, a PDF or a text file.`;
  if (file.size > max) return `${file.name} is larger than ${words}. Attach the part that matters.`;
  return file.size === 0 ? `${file.name} is empty.` : null;
}

/** "PDF", "MD", "PNG": the mark on a file's card. */
export function kindMark(name: string, mediaType: string): string {
  if (mediaType === "application/pdf") return "PDF";
  const extension = /\.([a-z0-9]{1,4})$/i.exec(name)?.[1];
  return (extension ?? (mediaType.startsWith("image/") ? "IMG" : "TXT")).toUpperCase();
}

/** "PDF · 1.2 MB". */
export const describeFile = (name: string, mediaType: string, bytes: number) => `${kindMark(name, mediaType)} · ${formatBytes(bytes)}`;

/** What a model takes in besides text. */
export type Reads = { pictures: boolean; pdf: boolean };

/** What to say when the model will not be shown some of `files`; null when it reads them all, or that is not known yet. */
export function unreadWarning(files: { name: string; type: string }[], reads: Reads | null): string | null {
  if (!reads) return null;
  const missed = [!reads.pictures && files.some(isPicture) ? "pictures" : "", !reads.pdf && files.some((file) => file.type === "application/pdf") ? "PDFs" : ""].filter(Boolean);
  if (missed.length === 0) return null;
  return `Your model does not read ${missed.join(" or ")}, so it is told only the name. Another one can be chosen in Settings → AI.`;
}

export const uploadFile = (file: File, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<SentFile> => uploadForm<SentFile>("/api/admin/agent/files", file, onProgress, signal);

/** Forgets a file that was taken off before it was sent. When this fails the server drops it by itself within a day. */
export const discardFile = (id: string): Promise<unknown> => authed(`/api/admin/agent/files/${id}`, { method: "DELETE" }).catch(() => undefined);

/** The file's own bytes, for the owner's screen. */
export const readFile = async (id: string, signal?: AbortSignal): Promise<Blob> => (await authed(`/api/admin/agent/files/${id}`, { signal })).blob();
