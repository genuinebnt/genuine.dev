import { authed } from "./admin/client";

/** The site closed for planned work (Settings → Site notice). Mirrors `backend/src/domain/maintenance.rs`. */
export type Maintenance = {
  closed: boolean;
  /** What the page says; empty gives its own words. */
  message: string;
  /** An ISO moment the page names and the site opens at, or `null` when the owner opens it. */
  opens_at: string | null;
};

export const DEFAULT_MAINTENANCE: Maintenance = { closed: false, message: "", opens_at: null };
export const MAINTENANCE_LIMIT = 200;

/** A site that has opened by itself since is open, and the time it opened at is over. */
export const asItIsNow = (saved: Maintenance, now: number): Maintenance =>
  saved.opens_at !== null && Date.parse(saved.opens_at) <= now ? { ...saved, closed: false, opens_at: null } : saved;

export async function fetchMaintenance(): Promise<Maintenance> {
  const saved = (await (await authed("/api/admin/maintenance")).json()) as Partial<Maintenance>;
  return asItIsNow({ ...DEFAULT_MAINTENANCE, ...saved }, Date.now());
}

/** Rejects with the server's reason (a time that is over, words over the limit). */
export async function saveMaintenance(maintenance: Maintenance): Promise<void> {
  await authed("/api/admin/maintenance", { method: "PUT", body: JSON.stringify(maintenance) });
}

/** Opens the page as readers would get it with what is typed now. `gateway/unavailable.html` reads the same key. */
export function previewMaintenance({ message, opens_at }: Maintenance) {
  try {
    localStorage.setItem("maintenancePreview", JSON.stringify({ message, opens_at }));
  } catch {
    // Storage refused: the preview then shows the page for a site that cannot answer.
  }
  window.open("/unavailable?preview", "_blank", "noopener");
}
