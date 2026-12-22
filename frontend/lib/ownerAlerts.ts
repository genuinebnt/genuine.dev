import { authed } from "./admin/client";

/**
 * Which events reach the owner and how (Settings → Notifications). Mirrors
 * `backend/src/domain/owner_alerts.rs`. `email` and `digest` also keep the tray item.
 */
export type Channel = "tray" | "email" | "digest" | "off";

export type OwnerAlerts = {
  comment: Channel;
  job: Channel;
  deploy_failed: Channel;
  new_subscriber: Channel;
  errors: Channel;
  insights: Channel;
  /** Where `email` goes; required once any event is set to it. */
  email: string | null;
};

export const DEFAULT_OWNER_ALERTS: OwnerAlerts = {
  comment: "tray",
  job: "tray",
  deploy_failed: "tray",
  new_subscriber: "tray",
  errors: "tray",
  insights: "tray",
  email: null,
};

export const ALERT_EVENTS = [
  { key: "comment", label: "New comment", help: "A guestbook note, or a comment on a post or a review link." },
  { key: "job", label: "Job needs you", help: "Something the assistant or a background job left for you to decide, or that failed." },
  { key: "deploy_failed", label: "Deploy failed", help: "A deploy that did not come up." },
  { key: "new_subscriber", label: "New subscriber", help: "A reader confirmed their address for the newsletter." },
  { key: "errors", label: "Error spike", help: "A new kind of error reached the error log." },
  { key: "insights", label: "Insights", help: "New findings that need a look, grouped into one notification a run. Notes never notify." },
] as const satisfies readonly { key: Exclude<keyof OwnerAlerts, "email">; label: string; help: string }[];

/** Whether any event is routed to email or the weekly digest, which is when an address is needed. */
export const usesEmail = (alerts: OwnerAlerts): boolean => ALERT_EVENTS.some((event) => alerts[event.key] === "email" || alerts[event.key] === "digest");

export async function fetchOwnerAlerts(): Promise<OwnerAlerts> {
  return { ...DEFAULT_OWNER_ALERTS, ...((await (await authed("/api/admin/owner-alerts")).json()) as Partial<OwnerAlerts>) };
}

/** Rejects with the server's reason (an address is missing or not one). */
export async function saveOwnerAlerts(alerts: OwnerAlerts): Promise<void> {
  await authed("/api/admin/owner-alerts", { method: "PUT", body: JSON.stringify(alerts) });
}
