import { authed } from "./admin/client";
import { deviceName } from "./passkeys";

/** One signed-in device as Settings lists it. */
export type SignedInDevice = {
  id: string;
  method: "passphrase" | "passkey" | "earlier";
  user_agent: string;
  /** The address rounded to its network, `203.0.113.x`. */
  network: string;
  created_at: string;
  last_seen_at: string;
  /** The device asking, so the list can say "This device" and not offer to end it. */
  current: boolean;
};

export async function listDevices(): Promise<SignedInDevice[]> {
  return (await (await authed("/api/admin/sessions")).json()) as SignedInDevice[];
}

export async function endDevice(id: string): Promise<void> {
  await authed(`/api/admin/sessions/${id}`, { method: "DELETE" });
}

const HOW: Record<SignedInDevice["method"], string> = { passphrase: "passphrase", passkey: "passkey", earlier: "earlier sign-in" };

/** `Chrome on Mac · passkey · 203.0.113.x`: what tells one device from another without a name. */
export function deviceLine(device: SignedInDevice): string {
  const place = device.network && device.network !== "unknown" ? ` · ${device.network}` : "";
  return `${deviceName(device.user_agent)} · ${HOW[device.method]}${place}`;
}
