import { API } from "../api";

const KEY = "folio_token";

export const getToken = (): string | null =>
  typeof window !== "undefined" ? localStorage.getItem(KEY) : null;

/** Sent when the server refused the stored token on an admin request, so whichever screen is open can ask for the passphrase. */
export const AUTH_REFUSED_EVENT = "auth-refused";

function notifyAuthChange() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-change"));
}

export const setToken = (t: string) => {
  localStorage.setItem(KEY, t);
  notifyAuthChange();
};

export const clearToken = () => {
  localStorage.removeItem(KEY);
  notifyAuthChange();
};

export function logout() {
  clearToken();
}

/** What a sign-in attempt came to; the form shows each case differently. */
export type LoginResult =
  | { kind: "signed-in" }
  | { kind: "wrong"; attemptsLeft: number }
  | { kind: "locked"; retryAfterSecs: number }
  | { kind: "unreachable" };

/** Signs in with the owner's passphrase. The server counts wrong attempts and locks the form. */
export async function login(passphrase: string): Promise<LoginResult> {
  let res: Response;
  try {
    res = await fetch(`${API}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passphrase }),
    });
  } catch {
    return { kind: "unreachable" };
  }
  const body = (await res.json().catch(() => ({}))) as {
    token?: string;
    attempts_left?: number;
    retry_after_secs?: number;
  };
  if (res.ok && body.token) {
    setToken(body.token);
    return { kind: "signed-in" };
  }
  if (res.status === 429) return { kind: "locked", retryAfterSecs: body.retry_after_secs ?? 900 };
  if (res.status === 401) return { kind: "wrong", attemptsLeft: body.attempts_left ?? 0 };
  return { kind: "unreachable" };
}

/** What asking for a fresh token came to. */
export type RenewResult = "renewed" | "refused" | "unreachable";

/**
 * Swaps the token for a new one while it is still valid ("Stay signed in"). `refused` means the
 * server no longer accepts this token (it ended, or the owner signed out everywhere): only the
 * passphrase gets a session back.
 */
export async function renewToken(): Promise<RenewResult> {
  let res: Response;
  try {
    res = await fetch(`${API}/api/auth/renew`, { method: "POST", headers: { authorization: `Bearer ${getToken() ?? ""}` } });
  } catch {
    return "unreachable";
  }
  const body = (await res.json().catch(() => ({}))) as { token?: string };
  if (res.ok && body.token) {
    setToken(body.token);
    return "renewed";
  }
  return res.status === 401 ? "refused" : "unreachable";
}
