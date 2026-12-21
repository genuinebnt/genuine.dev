import { API } from "./apiBase";
import { authed } from "./admin/client";
import { setToken } from "./auth/session";

/** One passkey as Settings lists it; the key itself never leaves the server. */
export type Passkey = { id: string; name: string; created_at: string; last_used_at: string | null };

/** What the sign-in page makes of an attempt. */
export type PasskeyResult =
  | { kind: "signed-in" }
  | { kind: "cancelled" }
  | { kind: "unknown" }
  | { kind: "locked"; retryAfterSecs: number }
  | { kind: "unreachable" };

export function supportsPasskeys(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
}

/** Base64url without padding: how WebAuthn values travel in JSON. */
export function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** "Chrome on Mac": the name a passkey gets, so the list tells devices apart without asking for one. */
export function deviceName(userAgent: string): string {
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : "Browser";
  const system = /iPhone|iPad/.test(userAgent) ? "iOS" : /Android/.test(userAgent) ? "Android" : /Mac OS X/.test(userAgent) ? "Mac" : /Windows/.test(userAgent) ? "Windows" : /Linux/.test(userAgent) ? "Linux" : null;
  return system ? `${browser} on ${system}` : browser;
}

export async function listPasskeys(): Promise<Passkey[]> {
  return (await (await authed("/api/admin/passkeys")).json()) as Passkey[];
}

export async function removePasskey(id: string): Promise<void> {
  await authed(`/api/admin/passkeys/${id}`, { method: "DELETE" });
}

type CreationOptions = {
  challenge: string;
  rp: PublicKeyCredentialRpEntity;
  user: { id: string; name: string; displayName: string };
  pubKeyCredParams: PublicKeyCredentialParameters[];
  excludeCredentials: { type: "public-key"; id: string }[];
  authenticatorSelection: AuthenticatorSelectionCriteria;
  attestation: AttestationConveyancePreference;
  timeout: number;
};

/**
 * Adds a passkey for this device. The passphrase is asked for again by the confirm dialog and checked by the
 * server before it issues a challenge, so a stolen session cannot plant a key. Rejects with the browser's or the
 * server's reason; a cancelled prompt rejects with a `NotAllowedError`.
 */
export async function addPasskey(passphrase: string): Promise<Passkey> {
  const started = await authed("/api/admin/passkeys/options", { method: "POST", body: JSON.stringify({ passphrase }) });
  const options = (await started.json()) as CreationOptions;
  const made = (await navigator.credentials.create({
    publicKey: {
      ...options,
      challenge: fromBase64Url(options.challenge),
      user: { ...options.user, id: fromBase64Url(options.user.id) },
      excludeCredentials: options.excludeCredentials.map((c) => ({ ...c, id: fromBase64Url(c.id) })),
    },
  })) as PublicKeyCredential | null;
  if (!made) throw new Error("No passkey was made.");
  const response = made.response as AuthenticatorAttestationResponse;
  const saved = await authed("/api/admin/passkeys", {
    method: "POST",
    body: JSON.stringify({
      name: deviceName(navigator.userAgent),
      client_data_json: toBase64Url(response.clientDataJSON),
      attestation_object: toBase64Url(response.attestationObject),
    }),
  });
  return (await saved.json()) as Passkey;
}

/** Signs in with whichever passkey the browser holds for this site. */
export async function signInWithPasskey(): Promise<PasskeyResult> {
  let options: { challenge: string; rpId: string; userVerification: UserVerificationRequirement; timeout: number };
  try {
    const res = await fetch(`${API}/api/auth/passkey/options`, { method: "POST" });
    if (!res.ok) return { kind: "unreachable" };
    options = await res.json();
  } catch {
    return { kind: "unreachable" };
  }
  let got: PublicKeyCredential | null;
  try {
    got = (await navigator.credentials.get({
      publicKey: { ...options, challenge: fromBase64Url(options.challenge) },
    })) as PublicKeyCredential | null;
  } catch {
    return { kind: "cancelled" };
  }
  if (!got) return { kind: "cancelled" };
  const response = got.response as AuthenticatorAssertionResponse;
  let res: Response;
  try {
    res = await fetch(`${API}/api/auth/passkey`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        credential_id: toBase64Url(got.rawId),
        client_data_json: toBase64Url(response.clientDataJSON),
        authenticator_data: toBase64Url(response.authenticatorData),
        signature: toBase64Url(response.signature),
      }),
    });
  } catch {
    return { kind: "unreachable" };
  }
  const body = (await res.json().catch(() => ({}))) as { token?: string; retry_after_secs?: number };
  if (res.ok && body.token) {
    setToken(body.token);
    return { kind: "signed-in" };
  }
  if (res.status === 429) return { kind: "locked", retryAfterSecs: body.retry_after_secs ?? 900 };
  return { kind: "unknown" };
}
