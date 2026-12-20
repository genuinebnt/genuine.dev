import { authed } from "./client";
import { ago } from "../agent/time";

/** A live card pinned to the admin home (board 28, M283). */
export type Pin = {
  id: string;
  kind: string;
  title: string;
  tone: "bad" | "warn" | "good";
  refresh: "live" | "hourly" | "daily";
  value: number | null;
  note: string | null;
  /** When a card that is not live was last counted. */
  ran_at: string | null;
};

export type Pins = { pins: Pin[]; available: { kind: string; title: string }[] };

export const noPins: Pins = { pins: [], available: [] };

export async function getPins(): Promise<Pins> {
  return (await (await authed("/api/admin/pins")).json()) as Pins;
}

export async function pinCard(kind: string): Promise<Pin> {
  return (await (await authed("/api/admin/pins", { method: "POST", body: JSON.stringify({ kind }) })).json()) as Pin;
}

export async function unpinCard(id: string): Promise<void> {
  await authed(`/api/admin/pins/${id}`, { method: "DELETE" });
}

/** Counts a card now instead of on its schedule. */
export async function countAgain(id: string): Promise<Pin> {
  return (await (await authed(`/api/admin/pins/${id}/run`, { method: "POST" })).json()) as Pin;
}

/** The grey line under a card's number: "▲ 12% · live", or "↻ ran 2 h ago" for a card on a schedule. */
export function pinMeta(pin: Pin, now: number = Date.now()): string {
  if (pin.refresh === "live") return [pin.note, "live"].filter(Boolean).join(" · ");
  const ran = pin.ran_at ? `ran ${ago(pin.ran_at, now)}` : "not counted yet";
  return [pin.note, ran].filter(Boolean).join(" · ");
}
