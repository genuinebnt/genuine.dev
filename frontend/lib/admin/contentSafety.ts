import type { SettingsChange } from "../settingsHistory";
import { saveFile } from "../saveFile";
import { authed } from "./client";

/** Wire shapes of `/api/admin/sample-content` and `/api/admin/backup` (backend `infra::seed_control`, `infra::content_backup`). */

export interface SampleContentOverview {
  enabled: boolean;
  /** False until the owner has picked on or off once. */
  decided: boolean;
  sample_documents: number;
  owner_documents: number;
}

export interface SampleContentImpact {
  posts: number;
  wiki_chapters: number;
  til_notes: number;
  series: number;
  demo_activity_rows: number;
  /** Sample items that stay because a reader reacted to them. */
  adopted: { slug: string; title: string; reason: string }[];
}

export const getSampleContent = async (): Promise<SampleContentOverview> =>
  (await authed("/api/admin/sample-content")).json();

export const previewHidingSampleContent = async (): Promise<SampleContentImpact> =>
  (await authed("/api/admin/sample-content/preview")).json();

export const setSampleContent = async (enabled: boolean): Promise<SampleContentOverview> =>
  (await authed("/api/admin/sample-content", { method: "PUT", body: JSON.stringify({ enabled }) })).json();

export type BackupSchedule = "off" | "daily" | "weekly";

export interface BackupRun {
  id: string;
  trigger: "manual" | "schedule";
  started_at: string;
  finished_at: string | null;
  ok: boolean | null;
  files: number | null;
  files_changed: number | null;
  commit_sha: string | null;
  commit_url: string | null;
  error: string | null;
  /** The image copy that follows the writing; all null when the run did not copy images. */
  images_total: number | null;
  images_new: number | null;
  images_there: number | null;
  images_done_at: string | null;
  images_error: string | null;
}

export interface BackupSettings {
  repo: string;
  has_token: boolean;
  /** The last characters of the stored token; the token itself never leaves the server. */
  token_hint: string | null;
  schedule: BackupSchedule;
  copy_images: boolean;
  /** A backup, or the image copy that follows one, is going on now. */
  running: boolean;
  sizes: { images: number; image_bytes: number; writing_bytes: number };
  runs: BackupRun[];
}

export interface BackupConnection {
  private: boolean;
  can_push: boolean;
  default_branch: string;
}

export interface BackupImportReport {
  restoring_into_empty: boolean;
  new_documents: string[];
  identical_documents: number;
  differing_documents: string[];
  replaced_sample_documents: string[];
  new_collection_rows: number;
  /** Images the backup holds that this server does not; they arrive after the rest. */
  new_images: number;
  problems: string[];
}

export const getBackup = async (): Promise<BackupSettings> => (await authed("/api/admin/backup")).json();

/** A blank or omitted `token` keeps the stored one. */
export const saveBackup = async (settings: { repo: string; token?: string; schedule: BackupSchedule; copy_images: boolean }): Promise<BackupSettings> =>
  (await authed("/api/admin/backup", { method: "PUT", body: JSON.stringify(settings) })).json();

export const testBackupConnection = async (): Promise<BackupConnection> =>
  (await authed("/api/admin/backup/test")).json();

export const runBackupNow = async (): Promise<BackupRun> =>
  (await authed("/api/admin/backup/run", { method: "POST" })).json();

export const previewBackupImport = async (): Promise<BackupImportReport> =>
  (await authed("/api/admin/backup/import")).json();

export const applyBackupImport = async (): Promise<BackupImportReport> =>
  (await authed("/api/admin/backup/import", { method: "POST" })).json();

/** The settings sections that can be put back to their defaults (backend `api::settings_reset`). */
export type ResettableSection = "reading" | "festivals" | "home" | "feeds" | "notifications" | "writing" | "search" | "media" | "notice" | "time" | "features";

export const resetSettingsSection = async (section: ResettableSection): Promise<void> => {
  await authed("/api/admin/settings/reset", { method: "POST", body: JSON.stringify({ section }) });
};

/** What became of a run's image copy, in one line, and whether it went well (`null` while it is going on). */
export function imageCopyOutcome(run: BackupRun, running: boolean): { text: string; ok: boolean | null } | null {
  if (run.images_total === null) return null;
  const total = run.images_total.toLocaleString("en");
  const there = (run.images_there ?? 0).toLocaleString("en");
  if (run.images_error) return { text: `${run.images_error}. ${there} of ${total} are in the repository`, ok: false };
  if (run.images_done_at === null) {
    return running ? { text: `Copying, ${there} of ${total} so far`, ok: null } : { text: `Stopped at ${there} of ${total}. The next backup goes on from there`, ok: false };
  }
  const fresh = run.images_new ? `${run.images_new.toLocaleString("en")} new ${run.images_new === 1 ? "image" : "images"}` : "no new images";
  return { text: there === total ? `${fresh}, all ${total} there` : `${fresh}, ${there} of ${total} there. The next backup sends more`, ok: true };
}

/** Hands the browser the whole-site export (`GET /api/admin/backup/download`) as a file; the route needs the sign-in header, so a plain link cannot fetch it. */
export async function downloadExport(withImages: boolean): Promise<void> {
  saveFile(await (await authed(`/api/admin/backup/download${withImages ? "?images=true" : ""}`)).blob(), `genuine-dev-export-${new Date().toISOString().slice(0, 10)}.zip`);
}

export const getSettingsHistory = async (): Promise<SettingsChange[]> =>
  (await authed("/api/admin/settings/history")).json();

export const undoSettingsChange = async (id: string): Promise<void> => {
  await authed(`/api/admin/settings/history/${id}/undo`, { method: "POST" });
};
